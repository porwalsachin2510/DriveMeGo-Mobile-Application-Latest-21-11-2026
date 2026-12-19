import { io } from "socket.io-client";
import { SOCKET_URL } from "../config/env";
import { getAuthToken } from "../api/client";

let socket = null;

export function getSocket() {
  if (!socket) {
    socket = io(SOCKET_URL, {
      transports: ["websocket", "polling"],
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      auth: (cb) => cb({ token: getAuthToken() }),
    });
  }
  if (!socket.connected) socket.connect();
  return socket;
}

// Joins a booking room and keeps it joined across reconnects. Returns a cleanup function.
export function subscribeToBooking(bookingId, handlers) {
  const s = getSocket();
  const join = () => s.emit("join-booking-room", bookingId);
  join();
  s.on("connect", join);
  Object.entries(handlers).forEach(([event, fn]) => s.on(event, fn));
  return () => {
    s.off("connect", join);
    Object.entries(handlers).forEach(([event, fn]) => s.off(event, fn));
  };
}
