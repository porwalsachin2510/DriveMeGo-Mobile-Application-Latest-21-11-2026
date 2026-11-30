import { Pressable, StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { colors, gradients, radius, shadow } from "../theme";
import { WEEK_DAYS, formatMoney, normalizeDay } from "../utils/format";
import { formatTime12 } from "../utils/timeWindows";
import { routeCurrency, uniqueTripTimes } from "../hooks/useRoutes";
import { routeRating } from "./RouteCard";
import { resolveImage } from "./AppHeader";

const WEEKEND = new Set(["Sat", "Sun"]);

export function FeaturedRouteCard({ route, width, onBook }) {
  const currency = routeCurrency(route);
  const days = new Set((route.availableDays || []).map(normalizeDay).filter(Boolean));
  const times = uniqueTripTimes(route).slice(0, 3);
  const logo = resolveImage(route.companyLogo);
  const rating = routeRating(route);
  const soldOut = route.availableSeats === 0;

  return (
    <View style={[styles.card, shadow, { width }]}>
      <View style={styles.banner}>
        <Image source={require("../../assets/images/route-skyline.png")} style={StyleSheet.absoluteFill} contentFit="cover" />
        <View style={styles.badgeRow}>
          {route.isFeatured ? (
            <View style={styles.featured}>
              <Ionicons name="star" size={10} color="#B45309" />
              <Text style={styles.featuredText}>FEATURED</Text>
            </View>
          ) : (
            <View />
          )}
          <View style={styles.verified}>
            <Ionicons name="checkmark-circle" size={11} color="#fff" />
            <Text style={styles.verifiedText}>VERIFIED</Text>
          </View>
        </View>
      </View>

      <View style={styles.body}>
        <View style={styles.operatorRow}>
          <View style={styles.logo}>
            {logo ? (
              <Image source={{ uri: logo }} style={StyleSheet.absoluteFill} contentFit="cover" />
            ) : (
              <Ionicons name="business" size={15} color={colors.warning} />
            )}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.operator} numberOfLines={1}>{route.operator || "Verified partner"}</Text>
            <Text style={styles.provider}>Verified provider</Text>
          </View>
          {rating ? (
            <View style={styles.rating}>
              <Ionicons name="star" size={10} color="#F59E0B" />
              <Text style={styles.ratingText}>{rating}</Text>
            </View>
          ) : null}
        </View>

        <View style={styles.timeline}>
          <View style={styles.stop}>
            <View style={[styles.dot, { backgroundColor: colors.teal }]} />
            <Text style={styles.place} numberOfLines={1}>{route.fromLocation}</Text>
          </View>
          <View style={styles.connector} />
          <View style={styles.stop}>
            <View style={[styles.dot, { backgroundColor: colors.info }]} />
            <Text style={styles.place} numberOfLines={1}>{route.toLocation}</Text>
          </View>
        </View>

        <Label icon="calendar-outline" text="Available days" />
        <View style={styles.wrap}>
          {WEEK_DAYS.map((d) => {
            const on = days.size === 0 || days.has(d);
            const weekend = WEEKEND.has(d);
            return (
              <View
                key={d}
                style={[styles.dayPill, { backgroundColor: !on ? "#F1F5F9" : weekend ? colors.warningSoft : colors.tealSoft }]}
              >
                <Text style={[styles.dayText, { color: !on ? colors.subtle : weekend ? colors.warning : colors.tealDark }]}>
                  {d.toUpperCase()}
                </Text>
              </View>
            );
          })}
        </View>

        <Label icon="time-outline" text="Trip times" />
        <View style={styles.wrap}>
          {times.length ? (
            times.map((t) => (
              <View key={t} style={styles.timePill}>
                <Text style={styles.timeText}>{formatTime12(t)}</Text>
              </View>
            ))
          ) : (
            <Text style={styles.provider}>Arranged with provider</Text>
          )}
        </View>

        <View style={styles.footer}>
          <View style={{ flexShrink: 1 }}>
            <Text style={styles.priceLabel}>MONTHLY PASS</Text>
            <Text style={styles.price} numberOfLines={1}>
              {formatMoney(route.monthlyPrice ?? route.pricing?.monthlyOneWayPrice, currency)}
            </Text>
          </View>
          <Pressable
            onPress={() => onBook(route)}
            disabled={soldOut}
            accessibilityRole="button"
            accessibilityLabel={`Book route from ${route.fromLocation} to ${route.toLocation}`}
            style={({ pressed }) => [{ opacity: soldOut ? 0.5 : pressed ? 0.85 : 1 }]}
          >
            <LinearGradient colors={gradients.primary} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.book}>
              <Text style={styles.bookText}>{soldOut ? "Full" : "Book This Route"}</Text>
              <Ionicons name="chevron-forward" size={12} color="#fff" />
            </LinearGradient>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

function Label({ icon, text }) {
  return (
    <View style={styles.label}>
      <Ionicons name={icon} size={12} color={colors.muted} />
      <Text style={styles.labelText}>{text.toUpperCase()}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, overflow: "hidden" },
  banner: { height: 78, backgroundColor: colors.tealSoft, padding: 8 },
  badgeRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  featured: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.pill,
    backgroundColor: "#FDE68A",
  },
  featuredText: { fontSize: 9.5, fontWeight: "800", color: "#92400E", letterSpacing: 0.4 },
  verified: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.pill,
    backgroundColor: colors.tealDark,
  },
  verifiedText: { fontSize: 9.5, fontWeight: "800", color: "#fff", letterSpacing: 0.4 },
  body: { padding: 12, paddingTop: 0 },
  operatorRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: -14 },
  logo: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.warningSoft,
    borderWidth: 2,
    borderColor: colors.card,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  operator: { fontSize: 12.5, fontWeight: "800", color: colors.navy, marginTop: 12 },
  provider: { fontSize: 11, color: colors.tealDark },
  rating: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    marginTop: 12,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radius.pill,
    backgroundColor: colors.warningSoft,
  },
  ratingText: { fontSize: 10.5, fontWeight: "800", color: colors.warning },
  timeline: { marginTop: 10 },
  stop: { flexDirection: "row", alignItems: "center", gap: 8 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  connector: { width: 1.5, height: 8, marginLeft: 3.25, backgroundColor: colors.border },
  place: { flex: 1, fontSize: 12.5, fontWeight: "600", color: colors.navy },
  label: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 10, marginBottom: 5 },
  labelText: { fontSize: 9.5, color: colors.muted, fontWeight: "700", letterSpacing: 0.5 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 4 },
  dayPill: { paddingHorizontal: 6, paddingVertical: 2.5, borderRadius: radius.pill },
  dayText: { fontSize: 9, fontWeight: "700" },
  timePill: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: radius.pill, backgroundColor: colors.successSoft },
  timeText: { fontSize: 10.5, fontWeight: "700", color: colors.success },
  footer: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", marginTop: 12, gap: 8 },
  priceLabel: { fontSize: 9.5, color: colors.muted, fontWeight: "700", letterSpacing: 0.5 },
  price: { fontSize: 16, fontWeight: "800", color: colors.navy, marginTop: 1 },
  book: { flexDirection: "row", alignItems: "center", gap: 3, height: 32, paddingHorizontal: 12, borderRadius: radius.pill },
  bookText: { color: "#fff", fontWeight: "700", fontSize: 11.5 },
});
