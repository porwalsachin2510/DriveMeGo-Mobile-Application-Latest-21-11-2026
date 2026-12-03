import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";
import * as Location from "expo-location";
import { useAuth } from "./AuthContext";
import { b2cDriverService, managedDriverService } from "../services/driver";
import { dailyTripService } from "../services/partner";
import { getAuthToken } from "../api/client";
import { ROLES } from "../utils/roles";
import {
  PUSH_INTERVAL_MS,
  clearSession,
  loadSession,
  pushLocation,
  saveSession,
  startBackgroundUpdates,
  stopBackgroundUpdates,
} from "../lib/backgroundLocation";

const LocationContext = createContext(null);
const B2C_ROLES = [ROLES.B2C_PARTNER, ROLES.B2C_PARTNER_DRIVER];

const isRunning = (s) => ["IN_PROGRESS", "STARTED"].includes(String(s || "").toUpperCase().replace(/\s+/g, "_"));
const tripsOf = (res) => res?.data?.trips || res?.trips || [];

// The server is the source of truth: returns the running trip for this B2C user, or null.
async function findRunningB2CTrip(role) {
  const res = role === ROLES.B2C_PARTNER ? await dailyTripService.today() : await b2cDriverService.trips("today");
  return tripsOf(res).find((t) => isRunning(t.status)) || null;
}

export function LocationProvider({ children }) {
  const { user, isAuthenticated } = useAuth();
  const [sharing, setSharing] = useState(false);
  const [background, setBackground] = useState(false);
  const [activeTripId, setActiveTripIdState] = useState(null);
  const [coords, setCoords] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [error, setError] = useState(null);
  const subscription = useRef(null);
  const sessionRef = useRef(null);
  const backgroundRef = useRef(false);
  const lastPush = useRef(0);
  const role = user?.role;
  const kind = B2C_ROLES.includes(role) ? "b2c" : "managed";

  const stop = useCallback(async () => {
    subscription.current?.remove();
    subscription.current = null;
    sessionRef.current = null;
    backgroundRef.current = false;
    setSharing(false);
    setBackground(false);
    setActiveTripIdState(null);
    await clearSession();
    await stopBackgroundUpdates();
  }, []);

  const stopRef = useRef(stop);
  stopRef.current = stop;

  const foregroundPush = useCallback(async (c) => {
    // While the background task is running it already uploads every fix (foreground included).
    if (backgroundRef.current || !sessionRef.current) return;
    const now = Date.now();
    if (now - lastPush.current < PUSH_INTERVAL_MS) return;
    lastPush.current = now;
    try {
      const { active } = await pushLocation(sessionRef.current, c);
      if (!active) stopRef.current();
    } catch {
      // transient network failure; retried on the next fix
    }
  }, []);

  const start = useCallback(
    async (tripId) => {
      setError(null);
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== "granted") {
        setError("Location permission is required to share your live location.");
        return false;
      }

      let resolvedTripId = tripId || sessionRef.current?.tripId || null;
      if (!resolvedTripId && kind === "managed") {
        const res = await managedDriverService.activeTrip().catch(() => null);
        resolvedTripId = res?.trip?._id || res?.data?.trip?._id || null;
      }

      const session = { token: getAuthToken(), kind, role, userId: (user?._id || user?.id), tripId: resolvedTripId, startedAt: Date.now() };
      sessionRef.current = session;
      setActiveTripIdState(resolvedTripId);
      await saveSession(session);

      const bgOk = await startBackgroundUpdates();
      backgroundRef.current = bgOk;
      setBackground(bgOk);
      if (!bgOk) setError("Allow location \"All the time\" so passengers can track you while the app is closed.");

      const handle = (pos) => {
        const c = { latitude: pos.coords.latitude, longitude: pos.coords.longitude, speed: pos.coords.speed };
        setCoords(c);
        setLastUpdated(new Date());
        foregroundPush(c);
      };

      try {
        if (!subscription.current) {
          const first = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
          lastPush.current = 0;
          handle(first);
          // Push the first fix immediately even when the background task owns uploads,
          // so commuters see the driver right after the trip starts.
          if (bgOk) pushLocation(session, first.coords).catch(() => {});
          subscription.current = await Location.watchPositionAsync(
            { accuracy: Location.Accuracy.High, timeInterval: PUSH_INTERVAL_MS, distanceInterval: 5 },
            handle,
          );
        }
        setSharing(true);
        return true;
      } catch {
        setError("Could not read your location. Check GPS and try again.");
        return bgOk;
      }
    },
    [kind, role, (user?._id || user?.id), foregroundPush],
  );

  const setActiveTripId = useCallback((id) => {
    if (sessionRef.current) {
      sessionRef.current = { ...sessionRef.current, tripId: id || null };
      saveSession(sessionRef.current);
    }
    setActiveTripIdState(id || null);
  }, []);

  // Resume after the app was closed / reopened, and stop if the trip was completed elsewhere (e.g. web).
  const reconcile = useCallback(async () => {
    if (!isAuthenticated || !role) return;
    const saved = await loadSession();
    if (saved && saved.userId && (user?._id || user?.id) && String(saved.userId) !== String(user?._id || user?.id)) {
      await stop();
      return;
    }
    if (B2C_ROLES.includes(role)) {
      const running = await findRunningB2CTrip(role).catch(() => undefined);
      if (running === undefined) {
        if (saved && !subscription.current) await start(saved.tripId);
        return;
      }
      if (running) {
        if (!subscription.current || sessionRef.current?.tripId !== running._id) await start(running._id);
      } else if (saved || subscription.current) {
        await stop();
      }
      return;
    }
    if (saved && !subscription.current) await start(saved.tripId);
  }, [isAuthenticated, role, (user?._id || user?.id), start, stop]);

  const reconcileRef = useRef(reconcile);
  reconcileRef.current = reconcile;

  useEffect(() => {
    if (isAuthenticated) reconcileRef.current();
    else if (sessionRef.current || subscription.current) stop();
  }, [isAuthenticated, role, stop]);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") reconcileRef.current();
    });
    return () => sub.remove();
  }, []);

  useEffect(() => () => subscription.current?.remove(), []);

  const value = useMemo(
    () => ({ sharing, background, activeTripId, coords, lastUpdated, error, start, stop, setActiveTripId }),
    [sharing, background, activeTripId, coords, lastUpdated, error, start, stop, setActiveTripId],
  );

  return <LocationContext.Provider value={value}>{children}</LocationContext.Provider>;
}

export const useLocationSharing = () => {
  const ctx = useContext(LocationContext);
  if (!ctx) throw new Error("useLocationSharing must be used within LocationProvider");
  return ctx;
};
