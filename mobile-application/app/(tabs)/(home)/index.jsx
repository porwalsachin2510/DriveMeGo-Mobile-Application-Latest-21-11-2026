import { useMemo, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Screen } from "../../../src/components/Screen";
import { AppHeader } from "../../../src/components/AppHeader";
import { FeaturedRouteCard } from "../../../src/components/FeaturedRouteCard";
import { Button, Chip, EmptyState, Loading } from "../../../src/components/ui";
import { useRoutes } from "../../../src/hooks/useRoutes";
import { CampaignBanner } from "../../../src/components/CampaignBanner";
import { useAuth } from "../../../src/context/AuthContext";
import { routeStore } from "../../../src/lib/routeStore";
import { WEEK_DAYS } from "../../../src/utils/format";
import { TIME_WINDOWS, findTimeWindow } from "../../../src/utils/timeWindows";
import { colors, gradients, radius, shadow, type } from "../../../src/theme";

const DEFAULT_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"];
const TRUST_POINTS = ["Verified providers", "Fixed monthly pass", "Same ride, daily"];

const daysLabel = (days) => {
  if (days.length === 7) return "Every day";
  if (days.join() === DEFAULT_DAYS.join()) return "Mon – Fri";
  return days.join(", ");
};

const resolveCountry = (user, routes) => {
  const explicit = String(user?.country || "").trim();
  if (explicit) return /kuwait/i.test(explicit) ? "Kuwait" : explicit;
  const code = String(user?.countryCode || "");
  if (code.includes("965")) return "Kuwait";
  if (code.includes("971")) return "UAE";
  return routes?.[0]?.pricing?.currency === "KWD" ? "Kuwait" : "UAE";
};

export default function Home() {
  const router = useRouter();
  const { user } = useAuth();
  const { width } = useWindowDimensions();
  const [pickup, setPickup] = useState("");
  const [dropoff, setDropoff] = useState("");
  const [days, setDays] = useState(DEFAULT_DAYS);
  const [timeKey, setTimeKey] = useState("morning");
  const [sheet, setSheet] = useState(null);
  const { data, isLoading, refetch, isRefetching } = useRoutes();

  const routes = data?.routes || [];
  const country = resolveCountry(user, routes);
  const cardWidth = Math.min(Math.round((width - 40) * 0.82), 300);

  const featured = useMemo(() => {
    const flagged = routes.filter((r) => r.isFeatured);
    return (flagged.length ? flagged : routes).slice(0, 6);
  }, [routes]);

  const toggleDay = (d) =>
    setDays((prev) => {
      const next = prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d];
      return WEEK_DAYS.filter((x) => next.includes(x));
    });

  const search = () =>
    router.push({
      pathname: "/search",
      params: { pickup: pickup.trim(), dropoff: dropoff.trim(), days: JSON.stringify(days), time: timeKey },
    });

  const book = (route) => {
    routeStore.setRoute(route);
    router.push(`/booking/${route.routeId || route._id}`);
  };

  return (
    <Screen header={<AppHeader />} tabBarSpace refreshing={isRefetching} onRefresh={refetch} contentStyle={{ paddingHorizontal: 0 }}>
      <View style={styles.hero}>
        <Image source={require("../../../assets/images/home-hero.png")} style={styles.heroImg} contentFit="cover" contentPosition="right" />
        <LinearGradient
          colors={[colors.bg, "rgba(244,250,252,0.85)", "rgba(244,250,252,0)"]}
          locations={[0, 0.45, 0.75]}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={StyleSheet.absoluteFill}
        />
        <View style={styles.heroText}>
          <Text style={styles.heroTitle}>We Are</Text>
          <Text style={[styles.heroTitle, { color: colors.teal }]}>Drive Me Go.</Text>
          <Text style={styles.heroCopy}>
            We have the power to move the future — not simply by getting you from one place to another, but by opening new
            possibilities. Drive Me Go gives you the freedom to go anywhere.
          </Text>
          <View style={styles.countryPill}>
            <Ionicons name="location" size={13} color={colors.teal} />
            <Text style={styles.countryLabel}>Showing routes for:</Text>
            <Text style={styles.countryValue}>{country}</Text>
          </View>
        </View>
      </View>

      <View style={[styles.searchCard, shadow]}>
        <View style={styles.searchHead}>
          <View style={styles.searchIcon}>
            <Ionicons name="navigate" size={17} color="#fff" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.searchTitle}>Find your daily commute</Text>
            <Text style={styles.searchSub}>Set your route and days — we&apos;ll match you with verified everyday rides.</Text>
          </View>
          <View style={styles.countryChip}>
            <Ionicons name="location" size={12} color={colors.teal} />
            <Text style={styles.countryChipText}>{country}</Text>
          </View>
        </View>

        <LocationInput label="From" placeholder="Enter pickup location" value={pickup} onChangeText={setPickup} onSubmitEditing={search} />
        <LocationInput label="To" placeholder="Enter drop location" value={dropoff} onChangeText={setDropoff} onSubmitEditing={search} />

        <View style={styles.row}>
          <SelectField icon="calendar-outline" label="Commute Days" value={daysLabel(days)} onPress={() => setSheet("days")} />
          <SelectField icon="time-outline" label="Time" value={findTimeWindow(timeKey).label} onPress={() => setSheet("time")} />
        </View>

        <View style={styles.trustRow}>
          {TRUST_POINTS.map((t) => (
            <View key={t} style={styles.trust}>
              <Ionicons name="checkmark-circle" size={12} color={colors.success} />
              <Text style={styles.trustText}>{t}</Text>
            </View>
          ))}
        </View>

        <Pressable onPress={search} accessibilityRole="button" style={({ pressed }) => [{ opacity: pressed ? 0.88 : 1 }]}>
          <LinearGradient colors={gradients.primary} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.searchBtn}>
            <Ionicons name="search" size={17} color="#fff" />
            <Text style={styles.searchBtnText}>Search Commutes</Text>
            <Ionicons name="chevron-forward" size={16} color="#fff" style={styles.searchBtnChevron} />
          </LinearGradient>
        </Pressable>
      </View>

      <View style={styles.sectionHead}>
        <View style={styles.sectionIcon}>
          <Ionicons name="star" size={15} color="#fff" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.sectionTitle}>Featured Routes &amp; Trips</Text>
          <Text style={styles.sectionSub}>Curated high-quality commutes with verified providers.</Text>
        </View>
        <Pressable onPress={() => router.push("/search")} hitSlop={8} style={styles.viewAll} accessibilityRole="link">
          <Text style={styles.viewAllText}>View All</Text>
          <Ionicons name="chevron-forward" size={14} color={colors.tealDark} />
        </Pressable>
      </View>

      {isLoading ? (
        <Loading />
      ) : featured.length ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          snapToInterval={cardWidth + 12}
          decelerationRate="fast"
          contentContainerStyle={styles.carousel}
        >
          {featured.map((route) => (
            <FeaturedRouteCard key={route.routeId || route._id} route={route} width={cardWidth} onBook={book} />
          ))}
        </ScrollView>
      ) : (
        <View style={{ paddingHorizontal: 20 }}>
          <EmptyState icon="bus-outline" title="No routes available yet" message="Check back soon — new verified routes are added regularly." />
        </View>
      )}

      <CampaignBanner placement="sidebar" />

      <View style={styles.ctaBand}>
        <View style={{ flex: 1 }}>
          <Text style={styles.ctaTitle}>Can&apos;t find your route?</Text>
          <Text style={styles.ctaSub}>Tell us where you travel and we&apos;ll match you with a verified provider.</Text>
        </View>
        <Button title="Request a route" small onPress={() => router.push("/request-route")} />
      </View>

      <CampaignBanner placement="footer" />
      <CampaignBanner placement="popup" />

      <View style={styles.footerBanner}>
        <Image source={require("../../../assets/images/city-footer.png")} style={styles.footerImg} contentFit="cover" contentPosition="right" />
        <LinearGradient
          colors={[colors.bg, "rgba(244,250,252,0)"]}
          locations={[0.2, 0.6]}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={StyleSheet.absoluteFill}
        />
        <View style={styles.footerText}>
          <Ionicons name="location" size={30} color={colors.teal} />
          <View>
            <Text style={styles.tagline}>Better Rides</Text>
            <Text style={[styles.tagline, { marginLeft: 16 }]}>Bigger Dreams</Text>
          </View>
        </View>
      </View>

      <Modal visible={!!sheet} transparent animationType="slide" onRequestClose={() => setSheet(null)}>
        <Pressable style={styles.backdrop} onPress={() => setSheet(null)} accessibilityLabel="Close" />
        <View style={styles.sheet}>
          <View style={styles.grabber} />
          {sheet === "days" ? (
            <>
              <Text style={[type.h2, { marginBottom: 12 }]}>Commute days</Text>
              <View style={styles.dayWrap}>
                {WEEK_DAYS.map((d) => (
                  <Chip key={d} label={d} active={days.includes(d)} onPress={() => toggleDay(d)} />
                ))}
              </View>
              <View style={{ height: 16 }} />
              <Button title="Done" icon="checkmark" onPress={() => setSheet(null)} disabled={!days.length} />
            </>
          ) : (
            <>
              <Text style={[type.h2, { marginBottom: 8 }]}>Preferred time</Text>
              {TIME_WINDOWS.map((w) => {
                const active = w.key === timeKey;
                return (
                  <Pressable
                    key={w.key}
                    onPress={() => {
                      setTimeKey(w.key);
                      setSheet(null);
                    }}
                    style={[styles.timeOption, active && styles.timeOptionActive]}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: active }}
                  >
                    <Ionicons name="time-outline" size={16} color={active ? colors.tealDark : colors.muted} />
                    <Text style={[styles.timeOptionText, active && { color: colors.tealDark }]}>{w.label}</Text>
                    {active ? <Ionicons name="checkmark-circle" size={18} color={colors.tealDark} /> : null}
                  </Pressable>
                );
              })}
            </>
          )}
        </View>
      </Modal>
    </Screen>
  );
}

function LocationInput({ label, ...props }) {
  return (
    <View style={styles.field}>
      <Ionicons name="location" size={18} color={colors.teal} />
      <View style={styles.fieldBody}>
        <Text style={styles.fieldLabel}>{label}</Text>
        <TextInput
          {...props}
          placeholderTextColor={colors.subtle}
          style={styles.fieldInput}
          returnKeyType="search"
          accessibilityLabel={label}
        />
      </View>
      <Ionicons name="chevron-forward" size={15} color={colors.subtle} />
    </View>
  );
}

function SelectField({ icon, label, value, onPress }) {
  return (
    <Pressable onPress={onPress} style={[styles.field, styles.half]} accessibilityRole="button" accessibilityLabel={`${label}: ${value}`}>
      <Ionicons name={icon} size={18} color={colors.teal} />
      <View style={styles.fieldBody}>
        <Text style={styles.fieldLabel}>{label}</Text>
        <Text style={styles.fieldValue} numberOfLines={1}>{value}</Text>
      </View>
      <Ionicons name="chevron-down" size={14} color={colors.navySoft} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hero: { minHeight: 260, justifyContent: "center", overflow: "hidden" },
  heroImg: { position: "absolute", top: 0, bottom: 0, right: 0, width: "68%" },
  heroText: { width: "64%", paddingLeft: 20, paddingTop: 8, paddingBottom: 36 },
  heroTitle: { fontSize: 27, lineHeight: 31, fontWeight: "800", color: colors.navy, letterSpacing: -0.5 },
  heroCopy: { fontSize: 12, lineHeight: 17.5, color: colors.navySoft, marginTop: 8 },
  countryPill: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 5,
    marginTop: 12,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.tealSoft,
    borderWidth: 1,
    borderColor: "#C9ECF0",
  },
  countryLabel: { fontSize: 11.5, color: colors.navySoft },
  countryValue: { fontSize: 12, fontWeight: "800", color: colors.tealDark },
  searchCard: {
    marginHorizontal: 16,
    marginTop: -24,
    backgroundColor: colors.card,
    borderRadius: radius.xl,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.border,
  },
  searchHead: { flexDirection: "row", alignItems: "flex-start", gap: 10, marginBottom: 12 },
  searchIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.tealDark, alignItems: "center", justifyContent: "center" },
  searchTitle: { fontSize: 15.5, fontWeight: "800", color: colors.navy },
  searchSub: { fontSize: 11.5, lineHeight: 16, color: colors.muted, marginTop: 2 },
  countryChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: radius.pill,
    backgroundColor: colors.tealSoft,
  },
  countryChipText: { fontSize: 11.5, fontWeight: "800", color: colors.tealDark },
  field: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 50,
    backgroundColor: colors.tealTint,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 12,
    marginBottom: 8,
  },
  fieldBody: { flex: 1, paddingVertical: 6 },
  fieldLabel: { fontSize: 10.5, color: colors.muted, fontWeight: "600" },
  fieldInput: { fontSize: 13, fontWeight: "500", color: colors.navy, paddingVertical: 1, marginTop: 1 },
  fieldValue: { fontSize: 12.5, fontWeight: "700", color: colors.navy, marginTop: 2 },
  row: { flexDirection: "row", gap: 8 },
  half: { flex: 1, gap: 8, paddingHorizontal: 10 },
  trustRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 2, marginBottom: 12 },
  trust: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.tealTint,
    borderWidth: 1,
    borderColor: colors.border,
  },
  trustText: { fontSize: 10.5, fontWeight: "600", color: colors.navySoft },
  searchBtn: { height: 46, borderRadius: radius.pill, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  searchBtnText: { color: "#fff", fontSize: 14.5, fontWeight: "700" },
  searchBtnChevron: { position: "absolute", right: 18 },
  sectionHead: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, marginTop: 22, marginBottom: 12 },
  sectionIcon: { width: 32, height: 32, borderRadius: 10, backgroundColor: colors.teal, alignItems: "center", justifyContent: "center" },
  sectionTitle: { fontSize: 15.5, fontWeight: "800", color: colors.navy },
  sectionSub: { fontSize: 11.5, color: colors.tealDark, marginTop: 1 },
  viewAll: { flexDirection: "row", alignItems: "center", gap: 2 },
  viewAllText: { fontSize: 12.5, fontWeight: "700", color: colors.tealDark },
  carousel: { paddingHorizontal: 16, paddingBottom: 6, gap: 12 },
  ctaBand: { flexDirection: "row", alignItems: "center", gap: 12, marginHorizontal: 20, marginTop: 16, padding: 16, borderRadius: radius.xl, backgroundColor: "#fff", ...shadow },
  ctaTitle: { fontSize: 15.5, fontWeight: "800", color: colors.navy },
  ctaSub: { fontSize: 12.5, color: colors.muted, marginTop: 2 },
  footerBanner: { height: 120, marginTop: 16, overflow: "hidden", justifyContent: "center" },
  footerImg: { position: "absolute", top: 0, bottom: 0, right: 0, width: "72%" },
  footerText: { flexDirection: "row", alignItems: "center", gap: 8, paddingLeft: 20 },
  tagline: { fontSize: 17, fontStyle: "italic", fontWeight: "600", color: colors.navySoft, letterSpacing: -0.2 },
  backdrop: { flex: 1, backgroundColor: colors.overlay },
  sheet: { backgroundColor: colors.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 18, paddingBottom: 30 },
  grabber: { alignSelf: "center", width: 36, height: 4, borderRadius: 2, backgroundColor: colors.border, marginBottom: 12 },
  dayWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  timeOption: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    height: 46,
    paddingHorizontal: 12,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    marginTop: 8,
  },
  timeOptionActive: { borderColor: colors.teal, backgroundColor: colors.tealTint },
  timeOptionText: { flex: 1, fontSize: 13.5, fontWeight: "600", color: colors.navy },
});
