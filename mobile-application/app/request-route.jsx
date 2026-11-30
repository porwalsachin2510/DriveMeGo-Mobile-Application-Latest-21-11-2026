import { useState } from "react";
import { Alert, StyleSheet, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { SubScreen, errorMessage } from "../src/components/SubScreen";
import { Button, Card, Chip, Field } from "../src/components/ui";
import { SelectField, TimeField, to12h } from "../src/components/forms";
import { DateField } from "../src/components/DateField";
import { routeRequestService } from "../src/services";
import { toISODate } from "../src/utils/format";
import { colors } from "../src/theme";

const DAYS = [
  { value: "MON", label: "Mon" },
  { value: "TUE", label: "Tue" },
  { value: "WED", label: "Wed" },
  { value: "THU", label: "Thu" },
  { value: "FRI", label: "Fri" },
  { value: "SAT", label: "Sat" },
  { value: "SUN", label: "Sun" },
];

const REQUEST_TYPES = [
  { value: "MONTHLY", label: "Monthly" },
  { value: "WEEKLY", label: "Weekly" },
  { value: "ONE_TIME", label: "One time" },
];

const tomorrow = () => {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d;
};

export default function RequestRouteScreen() {
  const router = useRouter();
  const qc = useQueryClient();
  const params = useLocalSearchParams();
  const [form, setForm] = useState({
    pickupLocation: typeof params.pickup === "string" ? params.pickup : "",
    dropoffLocation: typeof params.dropoff === "string" ? params.dropoff : "",
    preferredTime: "08:00",
    requestType: "MONTHLY",
    travelDays: ["MON", "TUE", "WED", "THU", "FRI"],
    expectedStartDate: tomorrow(),
  });
  const [error, setError] = useState("");
  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));

  const toggleDay = (day) =>
    set("travelDays", form.travelDays.includes(day) ? form.travelDays.filter((d) => d !== day) : [...form.travelDays, day]);

  const submit = useMutation({
    mutationFn: () =>
      routeRequestService.create({
        pickupLocation: form.pickupLocation.trim(),
        dropoffLocation: form.dropoffLocation.trim(),
        preferredTime: to12h(form.preferredTime),
        requestType: form.requestType,
        travelDays: form.travelDays,
        expectedStartDate: toISODate(form.expectedStartDate),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["most-requested"] });
      Alert.alert("Request submitted", "We'll notify you when a verified provider accepts your route.", [
        { text: "View my requests", onPress: () => router.replace("/route-requests") },
      ]);
    },
    onError: (e) => setError(errorMessage(e, "Could not submit your route request.")),
  });

  const onSubmit = () => {
    setError("");
    if (!form.pickupLocation.trim() || !form.dropoffLocation.trim()) return setError("Please enter both pickup and drop-off locations.");
    if (!form.expectedStartDate) return setError("Please choose an expected start date.");
    if (form.travelDays.length === 0) return setError("Please select at least one travel day.");
    submit.mutate();
  };

  return (
    <SubScreen eyebrow="Route Request" title="Request a Route" subtitle="Tell us where you travel and we'll match you with a verified provider." icon="add-circle-outline" keyboard>
      <Card style={{ padding: 16 }}>
        <Field label="Pickup location" required icon="location-outline" placeholder="e.g. Al Barsha" value={form.pickupLocation} onChangeText={(v) => set("pickupLocation", v)} />
        <Field label="Drop-off location" required icon="flag-outline" placeholder="e.g. Media City" value={form.dropoffLocation} onChangeText={(v) => set("dropoffLocation", v)} />

        <View style={styles.row}>
          <TimeField label="Preferred time" required value={form.preferredTime} onChange={(v) => set("preferredTime", v)} style={{ flex: 1 }} />
          <SelectField label="Request type" required value={form.requestType} options={REQUEST_TYPES} onChange={(v) => set("requestType", v)} />
        </View>

        <Text style={styles.label}>
          Travel days <Text style={{ color: colors.danger }}>*</Text>
        </Text>
        <View style={styles.days}>
          {DAYS.map((d) => (
            <Chip key={d.value} label={d.label} active={form.travelDays.includes(d.value)} onPress={() => toggleDay(d.value)} />
          ))}
        </View>

        <DateField label="Expected start date" value={form.expectedStartDate} onChange={(v) => set("expectedStartDate", v)} minimumDate={new Date()} style={{ marginTop: 14 }} />

        {error ? <Text style={styles.error} accessibilityRole="alert">{error}</Text> : null}

        <Button title="Submit Request" icon="send-outline" loading={submit.isPending} onPress={onSubmit} style={{ marginTop: 16 }} />
      </Card>
    </SubScreen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 12 },
  label: { fontSize: 13, fontWeight: "700", color: colors.navy, marginBottom: 8 },
  days: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  error: { color: colors.danger, fontSize: 13, marginTop: 12 },
});
