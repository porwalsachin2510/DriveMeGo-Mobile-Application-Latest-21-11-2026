import { Alert } from "react-native";
import { useRouter } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { MenuSheet } from "./MenuSheet";
import { useAuth } from "../context/AuthContext";
import { useLocationSharing } from "../context/LocationContext";

const ITEMS = [
  { icon: "calendar-outline", title: "Schedules", href: "/partner/schedules" },
  { icon: "car-sport-outline", title: "Fleet & Drivers", href: "/partner/fleet" },
  { icon: "chatbox-ellipses-outline", title: "Route Requests", href: "/partner/requests" },
  { icon: "trending-up-outline", title: "Earnings", href: "/partner/earnings" },
  { icon: "wallet-outline", title: "Wallet", href: "/partner/wallet" },
  { icon: "pricetag-outline", title: "My Commission", href: "/partner/commission" },
  { icon: "business-outline", title: "Settlements", href: "/partner/settlements" },
  { icon: "star-outline", title: "My Ratings", href: "/partner/ratings" },
  { icon: "newspaper-outline", title: "News & Updates", href: "/news" },
  { icon: "notifications-outline", title: "Notifications", href: "/notifications" },
  { icon: "person-circle-outline", title: "Account", href: "/partner/account" },
  { icon: "help-circle-outline", title: "Help & FAQs", href: "/faqs" },
  { icon: "document-text-outline", title: "Terms & Conditions", href: "/page/terms-and-conditions" },
  { icon: "shield-checkmark-outline", title: "Privacy Policy", href: "/page/privacy-policy" },
  { icon: "mail-outline", title: "Contact Us", href: "/page/contact-us" },
];

export function usePartnerLogout() {
  const router = useRouter();
  const qc = useQueryClient();
  const { logout } = useAuth();
  const { stop } = useLocationSharing();

  return () =>
    Alert.alert("Log out", "Are you sure you want to log out?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Log out",
        style: "destructive",
        onPress: async () => {
          try {
            stop?.();
          } catch {}
          await logout();
          qc.clear();
          router.replace("/(auth)/login");
        },
      },
    ]);
}

export function PartnerMoreSheet({ visible, onClose }) {
  const confirmLogout = usePartnerLogout();
  const items = [...ITEMS, { icon: "log-out-outline", title: "Log out", danger: true, onPress: confirmLogout }];
  return <MenuSheet visible={visible} onClose={onClose} items={items} />;
}
