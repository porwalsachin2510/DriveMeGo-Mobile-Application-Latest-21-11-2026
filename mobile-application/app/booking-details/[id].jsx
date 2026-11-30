import { Alert, Linking, StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import * as Clipboard from "expo-clipboard";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import { Screen } from "../../src/components/Screen";
import { AppHeader, resolveImage } from "../../src/components/AppHeader";
import { Badge, Button, Card, EmptyState, Loading } from "../../src/components/ui";
import { bookingService } from "../../src/services";
import { downloadAndShare } from "../../src/utils/download";
import { formatDateLong, formatMoney } from "../../src/utils/format";
import {
  bookingAmount,
  bookingFrom,
  canCancel,
  commuterStatusMeta,
  commuterStatusOf,
  hasTripStarted,
  isRoundTrip,
  isTripActive,
  legStatusMeta,
  returnTime,
  travelTime,
} from "../../src/utils/commuterBooking";
import { colors, radius, type } from "../../src/theme";

const POLL_MS = 5000;

export default function BookingDetails() {
  const params = useLocalSearchParams();
  const id = params.id || params.bookingId;
  const router = useRouter();
  const qc = useQueryClient();

  // Polls like the web page so trip start / complete by the partner or driver shows up live.
  const { data, isLoading, isError, refetch, isRefetching } = useQuery({
    queryKey: ["booking", id],
    queryFn: () => bookingService.details(id),
    enabled: !!id,
    refetchInterval: POLL_MS,
  });
  const b = bookingFrom(data);

  const cancel = useMutation({
    mutationFn: () => bookingService.cancel(id, "Cancelled by commuter"),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["bookings"] });
      qc.invalidateQueries({ queryKey: ["booking", id] });
      Alert.alert("Booking cancelled", "Your booking has been cancelled.");
    },
    onError: (e) => Alert.alert("Could not cancel", e?.response?.data?.message || "Please try again."),
  });

  const monthlyPassId = b?.monthlyPassId?._id || b?.monthlyPassId;
  const download = useMutation({
    mutationFn: () => downloadAndShare(bookingService.passCertificatePath(monthlyPassId), `monthly-pass-${monthlyPassId}.pdf`),
    onError: (e) => Alert.alert("Download failed", e?.response?.data?.message || e?.message || "Please try again."),
  });

  const back = () => (router.canGoBack() ? router.back() : router.replace("/(tabs)/trips"));

  if (isLoading) return <Screen header={<AppHeader onBack={back} />}><Loading /></Screen>;
  if (isError || !b?._id) {
    return (
      <Screen header={<AppHeader onBack={back} />}>
        <EmptyState
          icon="alert-circle-outline"
          title="Booking not found"
          message={isError ? "We couldn't load this booking. Pull to retry or go back." : undefined}
          action={<Button title="Back to My Rides" onPress={back} />}
        />
      </Screen>
    );
  }

  const status = commuterStatusOf(b);
  const meta = commuterStatusMeta(status);
  const round = isRoundTrip(b);
  const currency = b.currency || "AED";

  const driverInfo = b.driverInfo || (b.driverName ? { name: b.driverName, phone: b.driverPhoneNumber, profileImage: b.driverImage, isSelfDriver: b.isSelfDriver } : null);
  const outDriver = b.outboundDriverInfo || driverInfo;
  const retDriver = b.returnDriverInfo || driverInfo;
  const vehicleInfo = b.vehicleInfo || null;
  const outVehicle = b.outboundVehicleInfo || vehicleInfo;
  const retVehicle = b.returnVehicleInfo || vehicleInfo;
  const distinctDriver = round && outDriver && retDriver && (outDriver.name !== retDriver.name || outDriver.phone !== retDriver.phone);
  const distinctVehicle = round && outVehicle && retVehicle && outVehicle.licensePlate !== retVehicle.licensePlate;

  const partner = b.partnerInfo || (b.b2cPartnerId && typeof b.b2cPartnerId === "object"
    ? { name: b.b2cPartnerId.fullName || b.b2cPartnerId.name, phone: b.b2cPartnerId.phone || b.b2cPartnerId.whatsappNumber, email: b.b2cPartnerId.email }
    : null);

  const showTrack = isTripActive(b);
  const cancellable = canCancel(b);
  const locked = hasTripStarted(b);

  const confirmCancel = async () => {
    let message = "Are you sure you want to cancel this booking?";
    try {
      const res = await bookingService.cancellationPreview(id);
      const p = res?.data || res || {};
      if (p.cashCancellationDue > 0) {
        message = `A cancellation charge of ${formatMoney(p.cashCancellationDue, currency)} will be due.`;
      } else if (p.isFree) {
        message = `Free cancellation. Refund: ${formatMoney(p.refundAmount ?? p.refundableBase ?? 0, currency)}.`;
      } else if (p.cancellationFee != null) {
        message = `Cancellation fee: ${formatMoney(p.cancellationFee, currency)}${p.chargePercentage ? ` (${p.chargePercentage}%)` : ""}\nRefund to you: ${formatMoney(p.refundAmount ?? 0, currency)}`;
      }
    } catch {
      // Preview is informational; cancellation can still proceed without it.
    }
    Alert.alert("Cancel booking", message, [
      { text: "Keep", style: "cancel" },
      { text: "Cancel Booking", style: "destructive", onPress: () => cancel.mutate() },
    ]);
  };

  return (
    <Screen
      header={<AppHeader onBack={back} />}
      refreshing={isRefetching}
      onRefresh={refetch}
      footer={
        <View style={{ gap: 10 }}>
          {showTrack ? <Button title="Track Driver" icon="navigate" onPress={() => router.push(`/track-booking/${b._id}`)} /> : null}
          {monthlyPassId ? <Button title="Download Pass Certificate" variant="soft" icon="download-outline" onPress={() => download.mutate()} loading={download.isPending} /> : null}
          <View style={{ flexDirection: "row", gap: 12 }}>
            {cancellable ? <View style={{ flex: 1 }}><Button title="Cancel Booking" variant="danger" icon="close" onPress={confirmCancel} loading={cancel.isPending} /></View> : null}
            <View style={{ flex: 1 }}><Button title="Back to My Rides" variant="outline" icon="arrow-back" onPress={back} /></View>
          </View>
          {locked && !cancellable ? (
            <View style={styles.locked}>
              <Ionicons name="lock-closed-outline" size={14} color={colors.muted} />
              <Text style={type.small}>Cancellation is no longer available</Text>
            </View>
          ) : null}
        </View>
      }
    >
      <Card style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={styles.iconBox}><Ionicons name="receipt" size={24} color={colors.tealDark} /></View>
        <View style={{ flex: 1 }}>
          <Text style={type.h2}>Booking Details</Text>
          <Text style={type.small} numberOfLines={1}>Booking ID: #{String(b._id).slice(-8).toUpperCase()}</Text>
        </View>
        <Badge label={meta.label} tone={meta.tone} />
      </Card>

      {showTrack ? (
        <Card style={[styles.liveBanner, { marginTop: 14 }]}>
          <View style={styles.liveDot} />
          <Text style={{ flex: 1, color: colors.navy, fontWeight: "700" }}>Your trip is in progress. Track your driver live.</Text>
        </Card>
      ) : null}

      <Block title="Route Information" icon="location-outline">
        <Leg label={round ? "Outbound Route" : "Route"} from={b.pickupLocation || "-"} to={b.dropoffLocation || "-"} status={round ? b.outboundTripStatus : b.outboundTripStatus || null} />
        {round ? (
          <Leg label="Return Route" from={b.returnPickupLocation || b.dropoffLocation || "-"} to={b.returnDropoffLocation || b.pickupLocation || "-"} status={b.returnTripStatus} />
        ) : null}
      </Block>

      <Block title="Booking Details" icon="calendar-outline">
        <Info k="Travel Date" v={formatDateLong(b.travelDate || b.passStartDate)} />
        <Info k={round ? "Onward Time" : "Travel Time"} v={travelTime(b)} />
        {round ? <Info k="Return Time" v={returnTime(b)} /> : null}
        <Info k="Booking Type" v={b.bookingType ? b.bookingType.replace(/_/g, " ") : "ONE WAY"} />
        <Info k="Seats" v={String(b.numberOfSeats || 1)} />
        <Info k="Booked On" v={formatDateLong(b.bookingDate || b.createdAt)} />
        {b.isMonthlyPass ? (
          <>
            <Info k="Pass Duration" v={`${b.passDuration || 1} Month(s)`} />
            <Info k="Pass Start" v={formatDateLong(b.passStartDate)} />
            <Info k="Pass End" v={formatDateLong(b.passEndDate)} />
          </>
        ) : null}
      </Block>

      <DriverBlock title={distinctDriver ? "Driver — Outbound (From → To)" : "Driver Information"} driver={outDriver} />
      {distinctDriver ? <DriverBlock title="Driver — Return (To → From)" driver={retDriver} /> : null}

      <VehicleBlock title={distinctVehicle ? "Vehicle — Outbound (From → To)" : "Vehicle Information"} vehicle={outVehicle} />
      {distinctVehicle ? <VehicleBlock title="Vehicle — Return (To → From)" vehicle={retVehicle} /> : null}

      <Block title="Payment Information" icon="card-outline">
        <Info k="Payment Method" v={b.paymentMethod || "-"} />
        <Info k="Payment Status" v={String(b.paymentStatus || "PENDING").toUpperCase()} />
        {b.transactionId ? (
          <Text style={[type.small, { marginTop: 4 }]} onPress={() => Clipboard.setStringAsync(String(b.transactionId))}>
            Transaction ID: {b.transactionId} (tap to copy)
          </Text>
        ) : null}
        <View style={styles.total}>
          <Text style={[type.h3, { color: colors.navy }]}>Total Amount</Text>
          <Text style={{ fontSize: 18, fontWeight: "800", color: colors.tealDark }}>{formatMoney(bookingAmount(b), currency)}</Text>
        </View>
      </Block>

      {partner?.name || partner?.email ? (
        <Block title="Service Provider" icon="business-outline">
          <Info k="Name" v={partner.name || "-"} />
          {partner.phone ? <Info k="Contact" v={partner.phone} onPress={() => Linking.openURL(`tel:${partner.phone}`)} /> : null}
          {partner.email ? <Info k="Email" v={partner.email} /> : null}
        </Block>
      ) : null}

      <DailyTrips bookingId={b._id} />
    </Screen>
  );
}

function DriverBlock({ title, driver }) {
  const img = resolveImage(driver?.profileImage);
  return (
    <Block title={title} icon="person-outline">
      {driver?.name ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          {img ? (
            <Image source={{ uri: img }} style={styles.avatar} contentFit="cover" accessibilityLabel={driver.name} />
          ) : (
            <View style={[styles.avatar, styles.avatarFallback]}><Text style={{ color: "#fff", fontWeight: "800", fontSize: 18 }}>{driver.name.charAt(0)}</Text></View>
          )}
          <View style={{ flex: 1 }}>
            <Text style={type.h3}>{driver.name}</Text>
            {driver.isSelfDriver ? <Badge label="Partner Driver" tone="teal" style={{ alignSelf: "flex-start", marginTop: 4 }} /> : null}
            {driver.phone ? (
              <Text style={{ color: colors.teal, fontWeight: "700", marginTop: 4 }} onPress={() => Linking.openURL(`tel:${driver.phone}`)}>
                {driver.phone}
              </Text>
            ) : null}
          </View>
        </View>
      ) : (
        <Text style={type.small}>Driver not assigned yet</Text>
      )}
    </Block>
  );
}

function VehicleBlock({ title, vehicle }) {
  const img = resolveImage(vehicle?.image);
  return (
    <Block title={title} icon="car-outline">
      {vehicle ? (
        <>
          {img ? <Image source={{ uri: img }} style={styles.vehicle} contentFit="cover" accessibilityLabel={vehicle.model || "Vehicle"} /> : null}
          <Info k="Model" v={vehicle.model || "-"} />
          <Info k="Plate Number" v={vehicle.licensePlate || "-"} />
          <Info k="Type" v={vehicle.vehicleType || "-"} />
          <Info k="Color" v={vehicle.vehicleColor || "-"} />
          <Info k="Capacity" v={vehicle.seatingCapacity ? `${vehicle.seatingCapacity} seats` : "-"} />
        </>
      ) : (
        <Text style={type.small}>Vehicle information not available</Text>
      )}
    </Block>
  );
}

function DailyTrips({ bookingId }) {
  const q = useQuery({
    queryKey: ["booking", bookingId, "daily-trips"],
    queryFn: () => bookingService.dailyTrips(bookingId),
    refetchInterval: POLL_MS,
  });
  const all = Array.isArray(q.data?.data) ? q.data.data : [];
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const trips = all.filter((t) => !t.tripDate || new Date(t.tripDate) >= today || ["IN_PROGRESS", "IN PROGRESS"].includes(String(t.tripStatus).toUpperCase()));
  if (q.isLoading || all.length === 0) return null;
  return (
    <Block title={`Daily Trips (${trips.length})`} icon="list-outline">
      {trips.length === 0 ? <Text style={type.small}>No upcoming trips.</Text> : null}
      {trips.slice(0, 15).map((t, i) => {
        const m = legStatusMeta(t.tripStatus);
        return (
          <View key={String(t._id || i)} style={[styles.trip, i > 0 && styles.tripBorder]}>
            <View style={{ flex: 1 }}>
              <Text style={type.h3}>{formatDateLong(t.tripDate)}</Text>
              <Text style={type.small} numberOfLines={1}>{`${t.fromLocation || "-"} → ${t.toLocation || "-"}`}</Text>
              <Text style={type.small} numberOfLines={1}>
                {[t.pickupTime, t.driverName].filter(Boolean).join("  •  ")}
              </Text>
            </View>
            <Badge label={m.label} tone={m.tone} />
          </View>
        );
      })}
      {trips.length > 15 ? <Text style={[type.small, { marginTop: 8 }]}>{`+ ${trips.length - 15} more trips scheduled`}</Text> : null}
    </Block>
  );
}

function Block({ title, icon, children }) {
  return (
    <Card style={{ marginTop: 14 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 10 }}>
        <Ionicons name={icon} size={20} color={colors.teal} />
        <Text style={[type.h3, { flex: 1 }]}>{title}</Text>
      </View>
      {children}
    </Card>
  );
}

function Leg({ label, from, to, status }) {
  const m = status ? legStatusMeta(status) : null;
  return (
    <View style={styles.leg}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
        <Text style={styles.legLabel}>{label}</Text>
        {m ? <Badge label={m.label} tone={m.tone} /> : null}
      </View>
      <View style={styles.point}>
        <View style={[styles.dot, { backgroundColor: colors.teal }]} />
        <View style={{ flex: 1 }}>
          <Text style={type.small}>Pickup</Text>
          <Text style={type.h3}>{from}</Text>
        </View>
      </View>
      <View style={styles.line} />
      <View style={styles.point}>
        <View style={[styles.dot, { backgroundColor: colors.navy }]} />
        <View style={{ flex: 1 }}>
          <Text style={type.small}>Dropoff</Text>
          <Text style={type.h3}>{to}</Text>
        </View>
      </View>
    </View>
  );
}

function Info({ k, v, onPress }) {
  return (
    <View style={styles.info}>
      <Text style={type.small}>{k}</Text>
      <Text onPress={onPress} style={[type.body, { fontWeight: "600", flexShrink: 1, textAlign: "right", color: onPress ? colors.teal : colors.navy }]}>{v}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  iconBox: { width: 48, height: 48, borderRadius: 14, backgroundColor: colors.tealSoft, alignItems: "center", justifyContent: "center" },
  liveBanner: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: colors.infoSoft },
  liveDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.success },
  leg: { backgroundColor: colors.tealTint, borderRadius: radius.md, padding: 12, marginBottom: 8 },
  legLabel: { fontSize: 11, fontWeight: "800", color: colors.tealDark, letterSpacing: 0.6, textTransform: "uppercase" },
  point: { flexDirection: "row", alignItems: "center", gap: 10 },
  dot: { width: 12, height: 12, borderRadius: 6, borderWidth: 2, borderColor: "#fff" },
  line: { width: 2, height: 16, backgroundColor: colors.border, marginLeft: 5, marginVertical: 2 },
  info: { flexDirection: "row", justifyContent: "space-between", gap: 16, paddingVertical: 7 },
  total: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 8, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  trip: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10 },
  tripBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  avatar: { width: 52, height: 52, borderRadius: 26 },
  avatarFallback: { backgroundColor: colors.teal, alignItems: "center", justifyContent: "center" },
  vehicle: { width: "100%", height: 150, borderRadius: radius.md, marginBottom: 10 },
  locked: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 },
});
