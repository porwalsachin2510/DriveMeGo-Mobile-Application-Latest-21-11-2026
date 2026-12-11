import { Platform } from "react-native";
import * as Location from "expo-location";
import * as TaskManager from "expo-task-manager";
import * as SecureStore from "expo-secure-store";
import { API_BASE } from "../config/env";

// Must be defined at module scope (imported from the root layout) so the OS can wake
// the JS runtime and deliver locations even after the app is backgrounded or swiped away.
export const LOCATION_TASK = "dmg-live-trip-location";
export const PUSH_INTERVAL_MS = 5000;

const SESSION_KEY = "dmg_live_trip_session";
// AFTER_FIRST_UNLOCK lets the task read the session while the phone is locked.
const SECURE_OPTS = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK };
const isWeb = Platform.OS === "web";

export const backgroundSupported = !isWeb;

export async function saveSession(session) {
  const raw = JSON.stringify(session);
  if (isWeb) return globalThis.localStorage?.setItem(SESSION_KEY, raw);
  return SecureStore.setItemAsync(SESSION_KEY, raw, SECURE_OPTS);
}

export async function loadSession() {
  try {
    const raw = isWeb ? globalThis.localStorage?.getItem(SESSION_KEY) : await SecureStore.getItemAsync(SESSION_KEY, SECURE_OPTS);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export async function clearSession() {
  if (isWeb) return globalThis.localStorage?.removeItem(SESSION_KEY);
  return SecureStore.deleteItemAsync(SESSION_KEY, SECURE_OPTS).catch(() => {});
}

const endpointFor = (kind) => (kind === "managed" ? "/driver/update-location" : "/b2c-daily-trips/driver/update-location");

// Returns { active:false } when the server says the trip is no longer running
// (completed from web or mobile) so every caller can stop sharing.
export async function pushLocation(session, coords) {
  if (!session?.token) return { active: false };
  if (session.kind === "managed" && !session.tripId) return { active: true };
  const body =
    session.kind === "managed"
      ? { tripId: session.tripId, latitude: coords.latitude, longitude: coords.longitude, speed: coords.speed ?? undefined, timestamp: new Date().toISOString() }
      : { tripId: session.tripId || undefined, latitude: coords.latitude, longitude: coords.longitude };

  const res = await fetch(`${API_BASE}${endpointFor(session.kind)}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      Authorization: `Bearer ${session.token}`,
      "X-Client-Platform": "mobile",
    },
    body: JSON.stringify(body),
  });
  if (res.status === 401 || res.status === 403 || res.status === 404) return { active: false };
  const json = await res.json().catch(() => null);
  return { active: json?.tripActive !== false && json?.data?.tripActive !== false };
}

export async function isBackgroundRunning() {
  if (!backgroundSupported) return false;
  return Location.hasStartedLocationUpdatesAsync(LOCATION_TASK).catch(() => false);
}

export async function startBackgroundUpdates() {
  if (!backgroundSupported) return false;
  try {
    const bg = await Location.requestBackgroundPermissionsAsync();
    if (bg.status !== "granted") return false;
    if (await isBackgroundRunning()) return true;
    await Location.startLocationUpdatesAsync(LOCATION_TASK, {
      accuracy: Location.Accuracy.High,
      timeInterval: PUSH_INTERVAL_MS,
      distanceInterval: 10,
      deferredUpdatesInterval: PUSH_INTERVAL_MS,
      pausesUpdatesAutomatically: false,
      activityType: Location.ActivityType.AutomotiveNavigation,
      showsBackgroundLocationIndicator: true,
      foregroundService: {
        notificationTitle: "Trip in progress",
        notificationBody: "Sharing your live location with passengers until the trip is completed.",
        notificationColor: "#0F766E",
        killServiceOnDestroy: false,
      },
    });
    return true;
  } catch {
    // Expo Go / missing native config: fall back to foreground-only sharing.
    return false;
  }
}

export async function stopBackgroundUpdates() {
  if (!(await isBackgroundRunning())) return;
  await Location.stopLocationUpdatesAsync(LOCATION_TASK).catch(() => {});
}

let lastBackgroundPush = 0;

if (backgroundSupported && !TaskManager.isTaskDefined(LOCATION_TASK)) {
  TaskManager.defineTask(LOCATION_TASK, async ({ data, error }) => {
    if (error) return;
    const locations = data?.locations || [];
    const latest = locations[locations.length - 1];
    if (!latest) return;

    const session = await loadSession();
    if (!session) {
      await stopBackgroundUpdates();
      return;
    }

    const now = Date.now();
    if (now - lastBackgroundPush < PUSH_INTERVAL_MS - 500) return;
    lastBackgroundPush = now;

    try {
      const { active } = await pushLocation(session, latest.coords);
      if (!active) {
        await clearSession();
        await stopBackgroundUpdates();
      }
    } catch {
      // offline; the next location event retries
    }
  });
}
