import { useEffect, useState } from "react";
import { Linking, StyleSheet, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import { Screen } from "../../src/components/Screen";
import { AppHeader } from "../../src/components/AppHeader";
import { LiveMap } from "../../src/components/LiveMap";
import { Badge, Button, Card, EmptyState, Loading } from "../../src/components/ui";
import { bookingService } from "../../src/services";
import { getSocket, subscribeToBooking } from "../../src/lib/socket";
import { activeLegDriverId, activeLegLabel, activeLegRouteLabel, bookingFrom, isTripActive } from "../../src/utils/commuterBooking";
import { colors, type } from "../../src/theme";

// The socket delivers live positions; polling is only a safety net if the socket drops.
const FALLBACK_POLL_MS = 15000;

const toPoint = (loc) => {
  const lat = Number(loc?.latitude ?? loc?.lat);
  const lng = Number(loc?.longitude ?? loc?.lng);
  return Number.isFinite(lat) && Number.isFinite(lng) && (lat || lng) ? { latitude: lat, longitude: lng } : null;
};

const pointFromEvent = (data) => toPoint(data?.location) || toPoint(data);

function useLiveBookingSocket(bookingId, onEnded, onStarted) {
  const [livePoint, setLivePoint] = useState(null);
  const [liveAt, setLiveAt] = useState(null);
  const [connected, setConnected] = useState(false);
  const [ended, setEnded] = useState(false);

  useEffect(() => {
    if (!bookingId) return undefined;
    const socket = getSocket();
    const onLocation = (data) => {
      if (data?.bookingId && String(data.bookingId) !== String(bookingId)) return;
      const p = pointFromEvent(data);
      if (!p) return;
      setLivePoint(p);
      setLiveAt(data?.timestamp ? new Date(data.timestamp) : new Date());
      setEnded(false);
    };
    const onStop = () => {
      setEnded(true);
      setLivePoint(null);
      onEnded?.();
    };
    const onStart = () => {
      setEnded(false);
      onStarted?.();
    };
    const onConnect = () => setConnected(true);
    const onDisconnect = () => setConnected(false);

    setConnected(socket.connected);
    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    const unsubscribe = subscribeToBooking(String(bookingId), {
      "driver-location-update": onLocation,
      "b2c-driver-location": onLocation,
      "trip-completed": onStop,
      "stop-location-sharing": onStop,
      "b2c-trip-started": onStart,
    });
    return () => {
      unsubscribe();
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
    };
  }, [bookingId, onEnded, onStarted]);

  return { livePoint, liveAt, connected, ended };
}

export default function TrackBooking() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const queryClient = useQueryClient();
  const back = () => (router.canGoBack() ? router.back() : router.replace(`/booking-details/${id}`));

  const [refreshBooking] = useState(() => () => queryClient.invalidateQueries({ queryKey: ["booking", id] }));
  const live = useLiveBookingSocket(id, refreshBooking, refreshBooking);
  const pollMs = live.connected ? FALLBACK_POLL_MS : 5000;

  const bookingQ = useQuery({ queryKey: ["booking", id], queryFn: () => bookingService.details(id), refetchInterval: pollMs });
  const b = bookingFrom(bookingQ.data);
  const driverId = activeLegDriverId(b);

  const locQ = useQuery({
    queryKey: ["booking", id, "driver-location", driverId],
    queryFn: () => bookingService.driverLocation(driverId, id),
    enabled: !!driverId && !live.ended,
    refetchInterval: pollMs,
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
  const active = isTripActive(b) && !live.ended;
  const point = active ? live.livePoint || toPoint(loc.location) : null;
  const onReturn = loc.isReturnTrip || (activeLegLabel(b) || "").startsWith("Return");
  const driver = (onReturn ? b.returnDriverInfo : b.outboundDriverInfo) || b.driverInfo || {};
  const statusText = live.ended
    ? "Trip completed. Live location sharing has ended."
    : !active
      ? "This trip is not in progress. Tracking is available once your driver starts the trip."
      : loc.trackingAllowed === false && !live.livePoint
        ? loc.message || "Tracking is not available for this booking yet."
        : point
          ? live.livePoint
            ? "Driver is live"
            : "Driver is online"
          : loc.message || "Waiting for driver location...";

  return (
    <Screen header={<AppHeader onBack={back} />} refreshing={locQ.isRefetching} onRefresh={() => { bookingQ.refetch(); locQ.refetch(); }}>
      <Card>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Text style={type.h2}>Live Driver Tracking</Text>
          <Badge label={active ? "Live" : live.ended ? "Completed" : "Not Live"} tone={active ? "success" : "muted"} />
        </View>
        <Text style={[type.small, { marginTop: 4 }]}>Tracking: {activeLegRouteLabel(b, !!onReturn)}</Text>
        <View style={styles.status}>
          <View style={[styles.dot, { backgroundColor: point && active ? colors.success : colors.muted }]} />
          <Text style={[type.body, { flex: 1 }]}>{statusText}</Text>
        </View>
        <Text style={[type.small, { marginTop: 6 }]}>
          {live.connected ? "Real-time connection active" : "Reconnecting to real-time updates..."}
        </Text>
      </Card>

      <View style={{ marginTop: 14 }}>
        {point ? (
          <LiveMap marker={point} label={driver.name || "Driver"} vehicle height={360} />
        ) : (
          <Card style={styles.placeholder}>
            <Ionicons name={live.ended ? "checkmark-circle-outline" : "map-outline"} size={40} color={colors.teal} />
            <Text style={[type.small, { textAlign: "center", marginTop: 8 }]}>
              {live.ended ? "Your trip has been completed." : "The map will appear here when the driver shares location."}
            </Text>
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
        {point ? (
          <Text style={[type.small, { marginTop: 10 }]}>
            {`Last position: ${point.latitude.toFixed(5)}, ${point.longitude.toFixed(5)}`}
            {live.liveAt ? ` · ${live.liveAt.toLocaleTimeString()}` : ""}
          </Text>
        ) : null}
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
