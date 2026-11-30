import { useMemo, useState } from "react";
import { Alert, StyleSheet, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Screen } from "../../../src/components/Screen";
import { FilterRow, PartnerHeader, SegTabs } from "../../../src/components/partner";
import { Badge, Button, Card, EmptyState, Loading } from "../../../src/components/ui";
import { partnerBookingService } from "../../../src/services/partner";
import { bookingStatusMeta, formatDateTime, formatMoney } from "../../../src/utils/format";
import { getErrorMessage } from "../../../src/api/client";
import { colors, radius, type } from "../../../src/theme";

const FILTERS = [
  { key: "all", label: "All" },
  { key: "pending", label: "Pending" },
  { key: "accepted", label: "Accepted" },
  { key: "completed", label: "Completed" },
  { key: "cancelled", label: "Cancelled" },
];

const bucket = (s) => {
  const v = String(s || "").toUpperCase();
  if (v === "PENDING" || v === "PENDING_APPROVAL") return "pending";
  if (["ACCEPTED", "CONFIRMED", "ACTIVE", "BOOKED"].includes(v)) return "accepted";
  if (v === "COMPLETED") return "completed";
  return "cancelled";
};

// The "all" endpoint returns raw Mongo documents while "history" returns pre-formatted rows.
// Map both into one shape so the card renders the same details the web My Bookings tab shows.
const normalizeBooking = (b) => {
  const passenger = b.passengerId && typeof b.passengerId === "object" ? b.passengerId : null;
  const route = b.routeId && typeof b.routeId === "object" ? b.routeId : null;
  const rawStatus = b.bookingStatus || b.status || "";
  const isRoundTrip = String(b.bookingType || "").toUpperCase() === "ROUND_TRIP";
  return {
    _id: b._id,
    shortId: b.bookingId || String(b._id || "").slice(-8).toUpperCase(),
    passengerName: b.passengerName || passenger?.fullName || "Passenger",
    passengerPhone: b.passengerPhone || passenger?.whatsappNumber || "",
    pickup: b.pickup || b.pickupLocation || route?.fromLocation || "N/A",
    dropoff: b.dropoff || b.dropoffLocation || route?.toLocation || "N/A",
    status: String(rawStatus).toUpperCase(),
    date: b.travelDate || b.passStartDate || b.date || b.bookingDate || b.createdAt,
    time: b.outboundTripTime || b.travelTime || b.time || "",
    numberOfSeats: b.numberOfSeats || 1,
    isMonthlyPass: !!b.isMonthlyPass,
    isRoundTrip,
    amount: b.paymentAmount ?? b.amount ?? b.totalAmount ?? 0,
    currency: b.currency || "AED",
    paymentMethod: b.paymentMethod || "",
    driverName: b.outboundDriverName || b.driverName || b.assignedDriverId?.fullName || (b.isSelfDriver ? "Self-Driving" : ""),
  };
};

export default function PartnerBookings() {
  const qc = useQueryClient();
  const [tab, setTab] = useState("all");
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");

  const q = useQuery({
    queryKey: ["partner", "bookings", tab],
    queryFn: tab === "all" ? partnerBookingService.list : partnerBookingService.history,
  });

  const rows = useMemo(() => {
    const d = q.data?.data || q.data || {};
    const list = d.allBookings || d.bookings || (Array.isArray(d) ? d : []);
    return list.map(normalizeBooking);
  }, [q.data]);

  const counts = useMemo(() => {
    const c = { all: rows.length, pending: 0, accepted: 0, completed: 0, cancelled: 0 };
    rows.forEach((r) => (c[bucket(r.status)] += 1));
    return c;
  }, [rows]);

  const visible = rows.filter((r) => {
    if (filter !== "all" && bucket(r.status) !== filter) return false;
    const s = search.trim().toLowerCase();
    if (!s) return true;
    return [r.passengerName, r.pickup, r.dropoff, r.bookingId, r.passengerPhone].some((v) => String(v || "").toLowerCase().includes(s));
  });

  const update = useMutation({
    mutationFn: ({ id, status }) => partnerBookingService.updateStatus(id, { status }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["partner"] }),
    onError: (e) => Alert.alert("Could not update booking", getErrorMessage(e)),
  });

  const confirm = (id, status) =>
    Alert.alert(status === "ACCEPTED" ? "Accept booking?" : "Reject booking?", "The passenger will be notified.", [
      { text: "Cancel", style: "cancel" },
      { text: status === "ACCEPTED" ? "Accept" : "Reject", style: status === "ACCEPTED" ? "default" : "destructive", onPress: () => update.mutate({ id, status }) },
    ]);

  return (
    <Screen header={<PartnerHeader />} tabBarSpace refreshing={q.isRefetching} onRefresh={q.refetch}>
      <Text style={[type.h1, { marginBottom: 12 }]}>Bookings</Text>
      <SegTabs
        tabs={[
          { key: "all", label: "All Bookings", icon: "calendar-outline" },
          { key: "history", label: "History", icon: "time-outline" },
        ]}
        value={tab}
        onChange={setTab}
      />

      <View style={styles.search}>
        <Ionicons name="search" size={18} color={colors.tealDark} />
        <TextInput value={search} onChangeText={setSearch} placeholder="Search passenger, location or ID" placeholderTextColor={colors.subtle} style={styles.searchInput} />
      </View>
      <FilterRow items={FILTERS.map((f) => ({ ...f, count: counts[f.key] }))} value={filter} onChange={setFilter} />

      {q.isLoading ? (
        <Loading />
      ) : visible.length === 0 ? (
        <EmptyState icon="ticket-outline" title="No bookings found" message="Bookings from passengers will appear here." />
      ) : (
        visible.map((b) => {
          const meta = bookingStatusMeta(b.status);
          const pending = bucket(b.status) === "pending";
          return (
            <Card key={b._id} style={styles.card}>
              <View style={styles.rowBetween}>
                <View style={styles.idPill}>
                  <Text style={styles.idText}>#{b.shortId}</Text>
                </View>
                <Badge label={meta.label} tone={meta.tone} />
              </View>
              <Text style={type.h3} numberOfLines={1}>
                {b.passengerName}
              </Text>
              <Text style={[type.body, { fontWeight: "600" }]} numberOfLines={2}>
                {b.pickup} {"\u2192"} {b.dropoff}
              </Text>
              <View style={styles.meta}>
                <Meta icon="calendar-outline" label="Travel date" value={b.date ? formatDateTime(b.date) : "--"} />
                <Meta icon="time-outline" label="Pickup" value={b.time || "--"} />
              </View>
              <View style={styles.meta}>
                <Meta icon="person-outline" label="Driver" value={b.driverName || "Not assigned"} />
                <Meta icon="people-outline" label="Seats" value={`${b.numberOfSeats} seat${Number(b.numberOfSeats) === 1 ? "" : "s"}`} />
              </View>
              <View style={styles.rowBetween}>
                <Text style={type.small} numberOfLines={1}>
                  {b.isMonthlyPass ? "Monthly Pass" : b.isRoundTrip ? "Round Trip" : "One Way"}
                  {b.paymentMethod ? ` \u00B7 ${b.paymentMethod}` : ""}
                </Text>
                <Text style={{ fontWeight: "800", color: colors.tealDark }}>{formatMoney(b.amount, b.currency)}</Text>
              </View>
              {pending ? (
                <View style={[styles.row, { marginTop: 12, gap: 10 }]}>
                  <Button title="Reject" variant="outline" small icon="close" onPress={() => confirm(b._id, "REJECTED")} style={{ flex: 1 }} />
                  <Button title="Accept" small icon="checkmark" loading={update.isPending} onPress={() => confirm(b._id, "ACCEPTED")} style={{ flex: 1 }} />
                </View>
              ) : null}
            </Card>
          );
        })
      )}
    </Screen>
  );
}

function Meta({ icon, label, value, accent }) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={type.caption}>{label}</Text>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 3 }}>
        <Ionicons name={icon} size={14} color={colors.tealDark} />
        <Text style={{ fontSize: 13, fontWeight: "700", color: accent ? colors.success : colors.navy, flexShrink: 1 }} numberOfLines={1}>
          {value}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  search: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: "#fff", borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 14, height: 48, marginBottom: 12 },
  searchInput: { flex: 1, fontSize: 14, color: colors.navy },
  card: { padding: 14, marginBottom: 12, gap: 10 },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  idPill: { backgroundColor: colors.tealSoft, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 5 },
  idText: { color: colors.navy, fontWeight: "800", fontSize: 13 },
  meta: { flexDirection: "row", gap: 8, backgroundColor: colors.tealTint, borderRadius: radius.md, padding: 10 },
});
