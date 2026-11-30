// Mirrors the commuter booking rules used by the web CommuterBookingDetailsPage
// and CommuterMyBookingsPage so both apps show the same states and actions.

const idOf = (v) => (v && typeof v === "object" ? v._id || null : v || null);

// GET /b2c-bookings/booking/:id responds { success, data: { booking } }.
export const bookingFrom = (data) =>
  data?.data?.booking || data?.booking || (data?.data?._id ? data.data : null) || (data?._id ? data : null);

export const commuterStatusOf = (b) => String(b?.bookingStatus || b?.status || "").toUpperCase();

// CONFIRMED is the legacy "awaiting partner approval" state; only ACCEPTED is a real confirmation.
export const commuterStatusMeta = (status) => {
  switch (String(status || "").toUpperCase()) {
    case "PENDING":
    case "PENDING_APPROVAL":
    case "CONFIRMED":
      return { label: "Pending Approval", tone: "warning" };
    case "ACCEPTED":
      return { label: "Confirmed", tone: "success" };
    case "ACTIVE":
      return { label: "Active", tone: "success" };
    case "IN_PROGRESS":
      return { label: "In Progress", tone: "info" };
    case "COMPLETED":
      return { label: "Completed", tone: "info" };
    case "REJECTED":
      return { label: "Rejected", tone: "danger" };
    case "CANCELLED":
    case "CANCELED":
      return { label: "Cancelled", tone: "muted" };
    default: {
      const s = String(status || "");
      return { label: s ? s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, " ") : "Unknown", tone: "muted" };
    }
  }
};

export const isRoundTrip = (b) => String(b?.bookingType || "").toUpperCase() === "ROUND_TRIP";

export const bookingAmount = (b) => b?.paymentAmount ?? b?.totalAmount ?? b?.amount ?? b?.price ?? 0;

export const isTripActive = (b) => {
  if (!["ACCEPTED", "IN_PROGRESS"].includes(commuterStatusOf(b))) return false;
  return (
    b.outboundTripStatus === "IN_PROGRESS" ||
    (isRoundTrip(b) && b.returnTripStatus === "IN_PROGRESS") ||
    b.hasActiveTripInProgress === true
  );
};

export const hasTripStarted = (b) =>
  commuterStatusOf(b) === "IN_PROGRESS" ||
  ["IN_PROGRESS", "COMPLETED"].includes(b?.outboundTripStatus) ||
  ["IN_PROGRESS", "COMPLETED"].includes(b?.returnTripStatus) ||
  b?.hasActiveTripInProgress === true ||
  b?.hasAnyTripEverStarted === true;

export const canCancel = (b) => ["PENDING", "CONFIRMED", "ACCEPTED"].includes(commuterStatusOf(b)) && !hasTripStarted(b);

const outboundDriverId = (b) => {
  if (b.outboundIsSelfDriver) return idOf(b.b2cPartnerId);
  return idOf(b.outboundDriverId) || idOf(b.assignedDriverId) || (b.isSelfDriver ? idOf(b.b2cPartnerId) : null);
};

const returnDriverId = (b) => {
  if (b.returnIsSelfDriver) return idOf(b.b2cPartnerId);
  return idOf(b.returnDriverId) || outboundDriverId(b);
};

// Tracks the driver of the leg that is running (or next) — same auto-switch as web.
export const activeLegDriverId = (b) => {
  if (!b) return null;
  if (!isRoundTrip(b)) {
    if (b.isSelfDriver) return idOf(b.b2cPartnerId);
    return idOf(b.assignedDriverId) || outboundDriverId(b);
  }
  const ob = b.outboundTripStatus;
  const rb = b.returnTripStatus;
  if (rb === "IN_PROGRESS") return returnDriverId(b);
  if (ob === "IN_PROGRESS") return outboundDriverId(b);
  if (ob !== "COMPLETED" && ob !== "CANCELLED") return outboundDriverId(b);
  if (rb !== "COMPLETED" && rb !== "CANCELLED") return returnDriverId(b);
  return returnDriverId(b) || outboundDriverId(b);
};

export const activeLegLabel = (b) => {
  if (!isRoundTrip(b)) return null;
  const ob = b.outboundTripStatus;
  const rb = b.returnTripStatus;
  const onReturn =
    rb === "IN_PROGRESS" ||
    ((ob === "COMPLETED" || ob === "CANCELLED") && rb !== "COMPLETED" && rb !== "CANCELLED");
  return onReturn ? "Return leg (To → From)" : "Outbound leg (From → To)";
};

export const isOnReturnLeg = (b) => (activeLegLabel(b) || "").startsWith("Return");

// Human readable "Outbound leg: Al Barsha → Media City" using the booking's real stops.
export const activeLegRouteLabel = (b, forceReturn) => {
  if (!b) return null;
  const onReturn = forceReturn ?? isOnReturnLeg(b);
  const from = onReturn ? b.returnPickupLocation || b.dropoffLocation : b.pickupLocation;
  const to = onReturn ? b.returnDropoffLocation || b.pickupLocation : b.dropoffLocation;
  const route = `${from || "-"} → ${to || "-"}`;
  if (!isRoundTrip(b)) return route;
  return `${onReturn ? "Return leg" : "Outbound leg"}: ${route}`;
};

export const legStatusMeta = (s) => {
  switch (String(s || "SCHEDULED").toUpperCase().replace(/\s+/g, "_")) {
    case "IN_PROGRESS":
    case "STARTED":
      return { label: "In Progress", tone: "info" };
    case "COMPLETED":
      return { label: "Completed", tone: "success" };
    case "CANCELLED":
      return { label: "Cancelled", tone: "danger" };
    case "NO_SHOW":
      return { label: "No Show", tone: "warning" };
    default:
      return { label: "Scheduled", tone: "teal" };
  }
};

export const travelTime = (b) => {
  if (b?.travelTime || b?.outboundTripTime || b?.tripTime) return b.travelTime || b.outboundTripTime || b.tripTime;
  const tt = (b?.linkedSchedule || b?.schedule)?.tripTimes?.[0];
  if (tt) {
    const stop = [...(tt.outboundStopPoints || []), ...(tt.returnStopPoints || [])].find((s) => s.location === b.pickupLocation);
    return stop?.time || tt.departureTime || "-";
  }
  return "-";
};

export const returnTime = (b) => {
  if (b?.returnTripTime || b?.returnTime) return b.returnTripTime || b.returnTime;
  const tt = (b?.linkedSchedule || b?.schedule)?.tripTimes?.[0];
  if (tt) {
    const pickup = b.returnPickupLocation || b.dropoffLocation;
    const stop = tt.returnStopPoints?.find((s) => s.location === pickup);
    return stop?.time || tt.returnDepartureTime || "-";
  }
  return "-";
};
