import { Linking, StyleSheet, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import { Screen } from "../../src/components/Screen";
import { AppHeader } from "../../src/components/AppHeader";
import { LiveMap } from "../../src/components/LiveMap";
import { Badge, Button, Card, EmptyState, Loading } from "../../src/components/ui";
import { bookingService } from "../../src/services";
import { activeLegDriverId, activeLegLabel, activeLegRouteLabel, bookingFrom, isTripActive } from "../../src/utils/commuterBooking";
import { colors, type } from "../../src/theme";

const POLL_MS = 5000;

const toPoint = (loc) => {
  const lat = Number(loc?.latitude ?? loc?.lat);
  const lng = Number(loc?.longitude ?? loc?.lng);
  return Number.isFinite(lat) && Number.isFinite(lng) && (lat || lng) ? { latitude: lat, longitude: lng } : null;
};

export default function TrackBooking() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const back = () => (router.canGoBack() ? router.back() : router.replace(`/booking-details/${id}`));

  const bookingQ = useQuery({ queryKey: ["booking", id], queryFn: () => bookingService.details(id), refetchInterval: POLL_MS });
  const b = bookingFrom(bookingQ.data);
  const driverId = activeLegDriverId(b);

  const locQ = useQuery({
    queryKey: ["booking", id, "driver-location", driverId],
    queryFn: () => bookingService.driverLocation(driverId, id),
    enabled: !!driverId,
    refetchInterval: POLL_MS,
  });

  if (bookingQ.isLoading) return <Screen header={<AppHeader onBack={back} />}><Loading /></Screen>;
  if (!b?._id) {
    return (
      <Screen header={<AppHeader onBack={back} />}>
        <EmptyState icon="alert-circle-outline" title="Booking not found" action={<Button title="Go Back" onPress={back} />} />
      </Screen>
    );
  }

  const loc = locQ.data?.data || {};
  const point = toPoint(loc.location);
  const active = isTripActive(b);
  const onReturn = loc.isReturnTrip || (activeLegLabel(b) || "").startsWith("Return");
  const driver = (onReturn ? b.returnDriverInfo : b.outboundDriverInfo) || b.driverInfo || {};
  const statusText = !active
    ? "This trip is not in progress. Tracking is available once your driver starts the trip."
    : loc.trackingAllowed === false
      ? loc.message || "Tracking is not available for this booking yet."
      : point
        ? "Driver is online"
        : loc.message || "Waiting for driver location...";

  return (
    <Screen header={<AppHeader onBack={back} />} refreshing={locQ.isRefetching} onRefresh={() => { bookingQ.refetch(); locQ.refetch(); }}>
      <Card>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Text style={type.h2}>Live Driver Tracking</Text>
          <Badge label={active ? "Live" : "Not Live"} tone={active ? "success" : "muted"} />
        </View>
        <Text style={[type.small, { marginTop: 4 }]}>Tracking: {activeLegRouteLabel(b, !!onReturn)}</Text>
        <View style={styles.status}>
          <View style={[styles.dot, { backgroundColor: point && active ? colors.success : colors.muted }]} />
          <Text style={[type.body, { flex: 1 }]}>{statusText}</Text>
        </View>
      </Card>

      <View style={{ marginTop: 14 }}>
        {point && active ? (
          <LiveMap marker={point} label={driver.name || "Driver"} vehicle height={360} />
        ) : (
          <Card style={styles.placeholder}>
            <Ionicons name="map-outline" size={40} color={colors.teal} />
            <Text style={[type.small, { textAlign: "center", marginTop: 8 }]}>The map will appear here when the driver shares location.</Text>
          </Card>
        )}
      </View>

      <Card style={{ marginTop: 14 }}>
        <Text style={styles.caption}>{onReturn ? "RETURN ROUTE" : "ROUTE"}</Text>
        <Text style={[type.h3, { marginTop: 4 }]}>
          {onReturn
            ? `${b.returnPickupLocation || b.dropoffLocation} → ${b.returnDropoffLocation || b.pickupLocation}`
            : `${b.pickupLocation} → ${b.dropoffLocation}`}
        </Text>
        {driver.name ? (
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 12 }}>
            <View style={{ flex: 1 }}>
              <Text style={styles.caption}>DRIVER</Text>
              <Text style={type.h3}>{driver.name}</Text>
            </View>
            {driver.phone ? <Button title="Call" small icon="call" onPress={() => Linking.openURL(`tel:${driver.phone}`)} /> : null}
          </View>
        ) : null}
        {point ? <Text style={[type.small, { marginTop: 10 }]}>{`Last position: ${point.latitude.toFixed(5)}, ${point.longitude.toFixed(5)}`}</Text> : null}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  status: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 12 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  placeholder: { height: 220, alignItems: "center", justifyContent: "center" },
  caption: { fontSize: 10, fontWeight: "700", color: colors.muted, letterSpacing: 0.6 },
});
