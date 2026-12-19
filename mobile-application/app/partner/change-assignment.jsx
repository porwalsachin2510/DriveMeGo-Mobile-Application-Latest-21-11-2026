import { useMemo, useState } from "react";
import { Alert, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Screen } from "../../src/components/Screen";
import { PartnerHeader } from "../../src/components/partner";
import { Badge, Button, Card, EmptyState, Loading } from "../../src/components/ui";
import { SelectField } from "../../src/components/forms";
import { partnerService } from "../../src/services/partner";
import { getErrorMessage } from "../../src/api/client";
import { colors, radius, type } from "../../src/theme";

const STATUS_DOT = { available: colors.success, busy: colors.danger, scheduled: colors.warning, offline: colors.warning };

const driverLabel = (d) => {
  if (!d) return "Not assigned";
  const name = d.name || d.fullName || "Driver";
  return d.phoneNumber ? `${name} (${d.phoneNumber})` : name;
};
const vehicleLabel = (v) => {
  if (!v) return "Not assigned";
  return `${v.model || "Vehicle"}${v.licensePlate ? ` (${v.licensePlate})` : ""}${v.seatingCapacity ? ` - ${v.seatingCapacity} seats` : ""}`;
};

// One row per leg of every schedule trip-time, exactly like the web
// B2C_ChangeAssignmentModal, so each leg can be swapped independently.
const buildRows = (schedules, isDriver) => {
  const rows = [];
  for (const sch of schedules) {
    for (const tt of sch.tripTimes || []) {
      const isRound = tt.tripType === "Round Trip" && !!tt.arrivalTime;
      const tripLabel = isRound ? `${tt.departureTime} \u2192 ${tt.arrivalTime}` : tt.departureTime;
      const out = isDriver ? tt.effectiveDriver : tt.effectiveVehicle;
      rows.push({
        rowKey: `${sch._id}_${tt._id}_outbound`,
        scheduleId: sch._id,
        tripTimeId: tt._id,
        tripType: tt.tripType,
        leg: "outbound",
        tripLabel,
        legLabel: isRound ? "Onward" : null,
        currentId: out?._id ? String(out._id) : "",
        current: out || null,
      });
      if (isRound) {
        const ret = isDriver ? tt.effectiveReturnDriver : tt.effectiveReturnVehicle;
        rows.push({
          rowKey: `${sch._id}_${tt._id}_return`,
          scheduleId: sch._id,
          tripTimeId: tt._id,
          tripType: tt.tripType,
          leg: "return",
          tripLabel,
          legLabel: "Return",
          currentId: ret?._id ? String(ret._id) : "",
          current: ret || null,
        });
      }
    }
  }
  return rows;
};

export default function ChangeAssignment() {
  const { routeId, mode, from, to } = useLocalSearchParams();
  const isDriver = mode !== "vehicle";
  const qc = useQueryClient();
  const [selected, setSelected] = useState({});

  const optionsQ = useQuery({
    queryKey: ["partner", isDriver ? "drivers" : "fleet"],
    queryFn: isDriver ? partnerService.drivers : partnerService.fleet,
  });
  const schedulesQ = useQuery({
    queryKey: ["partner", "schedules", String(routeId)],
    queryFn: () => partnerService.schedules(routeId),
    enabled: !!routeId,
  });

  const options = useMemo(() => {
    if (isDriver) return optionsQ.data?.drivers || [];
    return (optionsQ.data?.fleet?.vehicles || []).filter((v) => v.status === "Active");
  }, [optionsQ.data, isDriver]);

  const rows = useMemo(() => buildRows(schedulesQ.data?.schedules || [], isDriver), [schedulesQ.data, isDriver]);

  const apply = useMutation({
    mutationFn: (row) => {
      const newId = selected[row.rowKey];
      const base = { scheduleId: row.scheduleId, tripTimeId: row.tripTimeId, leg: row.leg };
      return isDriver
        ? partnerService.changeTripDriver(routeId, { ...base, newDriverId: newId })
        : partnerService.changeTripVehicle(routeId, { ...base, newVehicleId: newId });
    },
    onSuccess: (data, row) => {
      if (data?.success === false) {
        Alert.alert("Could not apply change", data.message || "Please try again.");
        return;
      }
      setSelected((s) => ({ ...s, [row.rowKey]: "" }));
      qc.invalidateQueries({ queryKey: ["partner"] });
      Alert.alert(
        `${isDriver ? "Driver" : "Vehicle"} updated`,
        `Updated for the ${row.tripLabel}${row.legLabel ? ` (${row.legLabel})` : ""} trip.`
      );
    },
    onError: (e) => Alert.alert("Could not apply change", getErrorMessage(e)),
  });

  const optionsFor = (row) =>
    options
      .filter((o) => String(o._id) !== row.currentId)
      .map((o) => {
        const status = o.availability?.status || o.availabilityStatus || "available";
        return {
          value: String(o._id),
          label: isDriver ? driverLabel(o) : vehicleLabel(o),
          sub: status.charAt(0).toUpperCase() + status.slice(1),
          subColor: STATUS_DOT[status] || colors.muted,
          dot: STATUS_DOT[status] || colors.subtle,
        };
      });

  const loading = optionsQ.isLoading || schedulesQ.isLoading;
  const noun = isDriver ? "driver" : "vehicle";

  return (
    <Screen header={<PartnerHeader back />} refreshing={schedulesQ.isRefetching} onRefresh={schedulesQ.refetch}>
      <Text style={type.h1}>{isDriver ? "Change Driver" : "Change Vehicle"}</Text>
      {from || to ? (
        <Text style={[type.small, { marginBottom: 12 }]}>
          {from} {"\u2192"} {to}
        </Text>
      ) : null}

      <View style={styles.note}>
        <Ionicons name="information-circle" size={18} color={colors.info} />
        <Text style={styles.noteText}>
          Change the {noun} for each trip individually. Updating one trip only affects its upcoming generated trips and active bookings.
          Trips already started or completed are not changed.
        </Text>
      </View>

      {loading ? (
        <Loading />
      ) : schedulesQ.isError ? (
        <EmptyState icon="alert-circle-outline" title="Could not load trips" message={getErrorMessage(schedulesQ.error)} action={<Button title="Retry" onPress={() => schedulesQ.refetch()} />} />
      ) : rows.length === 0 ? (
        <EmptyState icon="calendar-outline" title="No scheduled trips" message="This route has no scheduled trips to update. Add a schedule first." />
      ) : (
        rows.map((row) => {
          const newId = selected[row.rowKey] || "";
          const busy = apply.isPending && apply.variables?.rowKey === row.rowKey;
          return (
            <Card key={row.rowKey} style={styles.row}>
              <View style={styles.rowHead}>
                <Ionicons name="time-outline" size={16} color={colors.tealDark} />
                <Text style={[type.h3, { fontSize: 15, flex: 1 }]}>{row.tripLabel}</Text>
                <Badge label={row.tripType || "One Way"} tone="teal" />
                {row.legLabel ? <Badge label={row.legLabel} tone={row.leg === "return" ? "warning" : "success"} /> : null}
              </View>

              <View style={styles.current}>
                <Text style={type.caption}>Currently assigned {noun}</Text>
                <Text style={styles.currentName}>{isDriver ? driverLabel(row.current) : vehicleLabel(row.current)}</Text>
              </View>

              <SelectField
                label={`Replace with (${isDriver ? "Driver" : "Vehicle"})`}
                value={newId}
                options={optionsFor(row)}
                onChange={(v) => setSelected((s) => ({ ...s, [row.rowKey]: v }))}
                placeholder={`Select a ${noun}`}
                icon={isDriver ? "person-outline" : "car-outline"}
                style={{ marginBottom: 10 }}
              />
              <Button title={busy ? "Applying..." : "Change"} icon="swap-horizontal" loading={busy} disabled={!newId || apply.isPending} onPress={() => apply.mutate(row)} />
            </Card>
          );
        })
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  note: { flexDirection: "row", gap: 8, padding: 12, borderRadius: radius.md, backgroundColor: colors.infoSoft, marginBottom: 14 },
  noteText: { flex: 1, fontSize: 13, lineHeight: 19, color: colors.navySoft },
  row: { padding: 14, marginBottom: 12, gap: 10 },
  rowHead: { flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" },
  current: { padding: 12, borderRadius: radius.md, backgroundColor: colors.tealTint, borderWidth: 1, borderColor: colors.border, gap: 2 },
  currentName: { fontSize: 15, fontWeight: "700", color: colors.navy },
});
