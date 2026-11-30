import { useEffect, useRef, useState } from "react";
import { Linking, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import { campaignService } from "../services";
import { colors, radius, shadow } from "../theme";

const ROTATE_MS = 5000;

function CampaignCard({ campaign, onPress, height }) {
  return (
    <Pressable onPress={onPress} style={[styles.card, { height }]} accessibilityRole="link" accessibilityLabel={campaign.title || "Sponsored"}>
      {campaign.imageUrl ? (
        <Image source={{ uri: campaign.imageUrl }} style={StyleSheet.absoluteFill} contentFit="cover" accessibilityIgnoresInvertColors />
      ) : null}
      <View style={styles.overlay}>
        <Text style={styles.sponsored}>Sponsored</Text>
        {campaign.title ? <Text style={styles.title} numberOfLines={1}>{campaign.title}</Text> : null}
        {campaign.description ? <Text style={styles.desc} numberOfLines={2}>{campaign.description}</Text> : null}
      </View>
    </Pressable>
  );
}

export function CampaignBanner({ placement = "top", style }) {
  const [index, setIndex] = useState(0);
  const [popupClosed, setPopupClosed] = useState(false);
  const tracked = useRef(new Set());

  const { data } = useQuery({
    queryKey: ["campaigns", placement],
    queryFn: () => campaignService.list(placement),
    staleTime: 5 * 60 * 1000,
  });
  const campaigns = Array.isArray(data?.campaigns) ? data.campaigns : [];
  const current = campaigns[index % (campaigns.length || 1)];

  useEffect(() => {
    if (campaigns.length < 2) return undefined;
    const t = setInterval(() => setIndex((i) => (i + 1) % campaigns.length), ROTATE_MS);
    return () => clearInterval(t);
  }, [campaigns.length]);

  useEffect(() => {
    if (!current?._id || tracked.current.has(current._id)) return;
    if (placement === "popup" && popupClosed) return;
    tracked.current.add(current._id);
    campaignService.trackView(current._id).catch(() => {});
  }, [current?._id, placement, popupClosed]);

  if (!current) return null;

  const open = () => {
    campaignService.trackClick(current._id).catch(() => {});
    if (current.targetUrl) Linking.openURL(current.targetUrl).catch(() => {});
  };

  if (placement === "popup") {
    return (
      <Modal visible={!popupClosed} transparent animationType="fade" onRequestClose={() => setPopupClosed(true)}>
        <View style={styles.backdrop}>
          <View style={styles.popup}>
            <Pressable onPress={() => setPopupClosed(true)} style={styles.close} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close advertisement">
              <Ionicons name="close" size={20} color="#fff" />
            </Pressable>
            <CampaignCard campaign={current} onPress={open} height={320} />
          </View>
        </View>
      </Modal>
    );
  }

  return (
    <View style={[styles.wrap, style]}>
      <CampaignCard campaign={current} onPress={open} height={placement === "footer" ? 140 : 160} />
      {campaigns.length > 1 ? (
        <View style={styles.dots}>
          {campaigns.map((c, i) => (
            <View key={c._id} style={[styles.dot, i === index && styles.dotActive]} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 20, marginTop: 16 },
  card: { borderRadius: radius.xl, overflow: "hidden", backgroundColor: colors.navy, justifyContent: "flex-end", ...shadow },
  overlay: { padding: 14, backgroundColor: "rgba(11,37,64,0.55)" },
  sponsored: { color: "rgba(255,255,255,0.8)", fontSize: 10.5, fontWeight: "700", textTransform: "uppercase", letterSpacing: 0.6 },
  title: { color: "#fff", fontSize: 16, fontWeight: "800", marginTop: 2 },
  desc: { color: "rgba(255,255,255,0.9)", fontSize: 12.5, marginTop: 2 },
  dots: { flexDirection: "row", justifyContent: "center", gap: 6, marginTop: 8 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.border || "#CFE3EA" },
  dotActive: { width: 16, backgroundColor: colors.teal },
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.6)", justifyContent: "center", padding: 24 },
  popup: { borderRadius: radius.xl, overflow: "hidden" },
  close: { position: "absolute", top: 10, right: 10, zIndex: 2, width: 32, height: 32, borderRadius: 16, backgroundColor: "rgba(0,0,0,0.5)", alignItems: "center", justifyContent: "center" },
});
