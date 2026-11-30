import { useMemo, useState } from "react";
import { Alert, FlatList, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import { AppHeader } from "../../src/components/AppHeader";
import { Badge, Button, Card, Chip, EmptyState, Loading } from "../../src/components/ui";
import { bookingService } from "../../src/services";
import { formatDate, formatMoney } from "../../src/utils/format";
import {
  bookingAmount,
  canCancel,
  commuterStatusMeta,
  commuterStatusOf,
  isRoundTrip,
  isTripActive,
  legStatusMeta,
  returnTime,
  travelTime,
} from "../../src/utils/commuterBooking";
import { colors, gradients, radius, type } from "../../src/theme";

export const bookingListFrom = (data) => data?.bookings || data?.data?.bookings || data?.data || (Array.isArray(data) ? data : []);

// Same buckets as the web My Rides tabs: CONFIRMED still awaits partner approval.
const TABS = [
  { key: "all", label: "All Bookings", match: () => true },
  { key: "pending", label: "Pending Approval", match: (s) => ["PENDING", "PENDING_APPROVAL", "CONFIRMED"].includes(s) },
  { key: "confirmed", label: "Confirmed", match: (s) => ["ACCEPTED", "ACTIVE", "IN_PROGRESS"].includes(s) },
  { key: "completed", label: "Completed", match: (s) => s === "COMPLETED" },
  { key: "cancelled", label: "Cancelled", match: (s) => ["CANCELLED", "REJECTED"].includes(s) },
];

export default function Trips() {
  const router = useRouter();
  const qc = useQueryClient();
  const [tab, setTab] = useState("all");
  // Polls so trip start / complete by the partner or driver is reflected without a manual refresh.
  const { data, isLoading, refetch, isRefetching } = useQuery({
    queryKey: ["bookings", "passenger"],
    queryFn: () => bookingService.passenger({}),
    refetchInterval: 10000,
  });

  const bookings = useMemo(() => bookingListFrom(data), [data]);
  const counts = useMemo(() => Object.fromEntries(TABS.map((t) => [t.key, bookings.filter((b) => t.match(commuterStatusOf(b))).length])), [bookings]);
  const list = bookings.filter((b) => TABS.find((t) => t.key === tab).match(commuterStatusOf(b)));

  const cancel = useMutation({
    mutationFn: (id) => bookingService.cancel(id, "Cancelled by commuter"),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["bookings"] }),
    onError: (e) => Alert.alert("Could not cancel", e?.response?.data?.message || "Please try again."),
  });

  const confirmCancel = (b) =>
    Alert.alert("Cancel booking", "Do you want to cancel this booking?", [
      { text: "Keep", style: "cancel" },
      { text: "Cancel Booking", style: "destructive", onPress: () => cancel.mutate(b._id) },
    ]);

  const header = (
    <View>
      <LinearGradient colors={gradients.hero} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.banner}>
        <View style={styles.bannerIcon}><Ionicons name="people" size={26} color="#fff" /></View>
        <View style={{ flex: 1 }}>
          <Text style={[type.h1, { color: "#fff" }]}>My Rides</Text>
          <Text style={{ color: "rgba(255,255,255,0.85)", marginTop: 2 }}>View and manage your ride bookings</Text>
        </View>
      </LinearGradient>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingBottom: 14 }} style={{ flexGrow: 0 }}>
        {TABS.map((t) => (
          <Chip key={t.key} label={`${t.label}  ${counts[t.key]}`} active={tab === t.key} onPress={() => setTab(t.key)} />
        ))}
      </ScrollView>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <AppHeader />
      <FlatList
        data={list}
        keyExtractor={(b) => String(b._id)}
        ListHeaderComponent={header}
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 120 }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} tintColor={colors.teal} />}
        renderItem={({ item }) => (
          <BookingCard
            booking={item}
            onOpen={() => router.push(`/booking-details/${item._id}`)}
            onTrack={() => router.push(`/track-booking/${item._id}`)}
            onCancel={() => confirmCancel(item)}
          />
        )}
        ListEmptyComponent={isLoading ? <Loading /> : <EmptyState icon="calendar-outline" title="No bookings yet" message="Book a verified route and it will appear here." action={<Button title="Find Routes" onPress={() => router.push("/(tabs)/routes")} />} />}
      />
    </View>
  );
}

function BookingCard({ booking: b, onOpen, onTrack, onCancel }) {
  const status = commuterStatusOf(b);
  const meta = commuterStatusMeta(status);
  const round = isRoundTrip(b);
  const from = b.pickupLocation || b.routeId?.fromLocation || b.fromLocation || "-";
  const to = b.dropoffLocation || b.routeId?.toLocation || b.toLocation || "-";
  const active = isTripActive(b);
  const driverName = b.driverName || b.driverInfo?.name || b.outboundDriverName;
  const vehicle = b.vehicleModel || b.vehicleInfo?.model;
  const plate = b.vehiclePlate || b.vehicleInfo?.licensePlate;
  const partnerName = b.partnerName || b.b2cPartnerId?.fullName || b.b2cPartnerId?.name;

  return (
    <Card style={{ marginBottom: 14 }}>
      <View style={styles.rowBetween}>
        <Badge label={meta.label} tone={meta.tone} />
        <Badge label={round ? "Round Trip" : "One Way"} tone="teal" icon={round ? "repeat" : "arrow-forward"} />
      </View>
      <Text style={[type.h2, { marginTop: 12 }]} numberOfLines={2}>{from} → {to}</Text>
      <Text style={[type.small, { marginTop: 2 }]}>Booking #{String(b._id).slice(-8).toUpperCase()}</Text>

      <View style={styles.grid}>
        <Detail icon="calendar-outline" label="Travel Date" value={formatDate(b.travelDate || b.passStartDate || b.createdAt)} />
        <Detail icon="time-outline" label={round ? "Onward Time" : "Time"} value={travelTime(b)} />
        {round ? <Detail icon="return-down-back-outline" label="Return Time" value={returnTime(b)} /> : null}
        <Detail icon="people-outline" label="Seats" value={String(b.numberOfSeats || 1)} />
        {driverName ? <Detail icon="person-outline" label="Driver" value={driverName} /> : null}
        {vehicle || plate ? <Detail icon="car-outline" label="Vehicle" value={[vehicle, plate].filter(Boolean).join(" · ")} /> : null}
        {partnerName ? <Detail icon="business-outline" label="Provider" value={partnerName} /> : null}
      </View>

      {b.outboundTripStatus || (round && b.returnTripStatus) ? (
        <View style={styles.legs}>
          <LegStatus label={round ? "Outbound" : "Trip"} status={b.outboundTripStatus} />
          {round ? <LegStatus label="Return" status={b.returnTripStatus} /> : null}
        </View>
      ) : null}

      <View style={[styles.rowBetween, styles.priceBox]}>
        <View>
          <Text style={styles.caption}>PAYMENT</Text>
          <Text style={{ fontWeight: "700", color: colors.navy }}>{b.paymentMethod || "-"}</Text>
          {b.paymentStatus ? <Text style={type.small}>{String(b.paymentStatus).toUpperCase()}</Text> : null}
        </View>
        <Text style={{ fontSize: 17, fontWeight: "800", color: colors.navy }}>{formatMoney(bookingAmount(b), b.currency || "AED")}</Text>
      </View>

      {active ? <View style={{ marginBottom: 10 }}><Button title="Track Driver" icon="navigate" onPress={onTrack} small /></View> : null}
      <View style={{ flexDirection: "row", gap: 10 }}>
        <View style={{ flex: 1 }}><Button title="View Details" variant="soft" icon="eye-outline" onPress={onOpen} small /></View>
        {canCancel(b) ? (
          <View style={{ flex: 1 }}><Button title="Cancel" variant="outline" icon="close" onPress={onCancel} small /></View>
        ) : null}
      </View>
    </Card>
  );
}

function Detail({ icon, label, value }) {
  return (
    <View style={styles.detail}>
      <Ionicons name={icon} size={14} color={colors.teal} />
      <View style={{ flex: 1 }}>
        <Text style={styles.caption}>{label.toUpperCase()}</Text>
        <Text style={{ color: colors.navy, fontWeight: "600" }} numberOfLines={1}>{value || "-"}</Text>
      </View>
    </View>
  );
}

function LegStatus({ label, status }) {
  const m = legStatusMeta(status);
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <Text style={type.small}>{label}:</Text>
      <Badge label={m.label} tone={m.tone} />
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { flexDirection: "row", alignItems: "center", gap: 14, padding: 18, borderRadius: radius.xl, marginBottom: 16 },
  bannerIcon: { width: 42, height: 42, borderRadius: 12, backgroundColor: "rgba(255,255,255,0.2)", alignItems: "center", justifyContent: "center" },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  grid: { flexDirection: "row", flexWrap: "wrap", marginTop: 12, rowGap: 10 },
  detail: { width: "50%", flexDirection: "row", alignItems: "flex-start", gap: 6, paddingRight: 8 },
  legs: { flexDirection: "row", flexWrap: "wrap", gap: 14, marginTop: 12 },
  priceBox: { backgroundColor: colors.tealTint, borderRadius: radius.md, padding: 12, marginVertical: 14 },
  caption: { fontSize: 10, fontWeight: "700", color: colors.muted, letterSpacing: 0.6 },
});
