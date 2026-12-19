import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import { Screen } from "../../src/components/Screen";
import { PartnerHeader } from "../../src/components/partner";
import { Badge, Card, EmptyState, Loading } from "../../src/components/ui";
import { settlementService } from "../../src/services/partner";
import { formatDate, formatMoney } from "../../src/utils/format";
import { colors, type } from "../../src/theme";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const STATUS_LABELS = {
  NOT_CALCULATED: "Not Calculated",
  CALCULATED: "Calculated",
  PENDING_PAYOUT: "Pending Payout",
  SETTLED: "Settled",
  DEBT_OUTSTANDING: "Debt Outstanding",
};

const formatTxnType = (t) =>
  String(t || "")
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());

export default function PartnerSettlements() {
  const now = new Date();
  const [cursor, setCursor] = useState({ month: now.getMonth() + 1, year: now.getFullYear() });
  const q = useQuery({ queryKey: ["partner", "settlement", cursor], queryFn: () => settlementService.mine(cursor) });
  const s = q.data?.settlement;
  const cur = s?.currency || "AED";
  const money = (v) => formatMoney(v, cur);

  const step = (delta) =>
    setCursor(({ month, year }) => {
      const idx = year * 12 + (month - 1) + delta;
      return { month: (idx % 12) + 1, year: Math.floor(idx / 12) };
    });

  const settled = s?.status === "SETTLED" || s?.status === "PAID";

  return (
    <Screen header={<PartnerHeader back />} refreshing={q.isRefetching} onRefresh={q.refetch}>
      <Text style={type.h1}>Settlements</Text>
      <Text style={[type.small, { marginBottom: 14 }]}>Monthly payout statement for your account.</Text>

      <Card style={styles.picker}>
        <Pressable onPress={() => step(-1)} hitSlop={10} accessibilityLabel="Previous month">
          <Ionicons name="chevron-back" size={22} color={colors.tealDark} />
        </Pressable>
        <Text style={type.h3}>
          {MONTHS[cursor.month - 1]} {cursor.year}
        </Text>
        <Pressable onPress={() => step(1)} hitSlop={10} accessibilityLabel="Next month">
          <Ionicons name="chevron-forward" size={22} color={colors.tealDark} />
        </Pressable>
      </Card>

      {q.isLoading ? (
        <Loading />
      ) : !s ? (
        <EmptyState icon="business-outline" title="No settlement data" message="Nothing to show for this month." />
      ) : (
        <>
          <Card style={styles.hero}>
            <View style={styles.rowBetween}>
              <Text style={type.caption}>Net payable</Text>
              <Badge label={STATUS_LABELS[s.status] || formatTxnType(s.status)} tone={settled ? "success" : "warning"} />
            </View>
            <Text style={styles.heroValue}>{money(s.netPayable)}</Text>
            <View style={styles.sep} />
            <Line label="Gross earnings" value={money(s.grossEarnings)} />
            <Line label="Commission collected" value={`-${money(s.commissionCollected)}`} danger />
            <Line label="Outstanding commission debt" value={money(s.commissionDebt)} />
            <Line label="Wallet balance" value={money(s.balance)} bold />
            <Line label="Bookings" value={String(s.bookingCount ?? 0)} />
            {s.settledAt ? <Line label="Settled on" value={formatDate(s.settledAt)} /> : null}
          </Card>

          {Number(s.commissionDebt) > 0 ? (
            <Card style={styles.debt}>
              <Ionicons name="alert-circle-outline" size={20} color={colors.danger} />
              <Text style={[type.small, { flex: 1, color: colors.danger }]}>
                You have an outstanding commission debt of {money(s.commissionDebt)}. Please top up your wallet to clear it and continue accepting bookings.
              </Text>
            </Card>
          ) : null}

          <Text style={[type.h2, { marginVertical: 10 }]}>
            Transactions for {MONTHS[cursor.month - 1]} {cursor.year}
          </Text>
          {(s.transactions || []).length === 0 ? (
            <EmptyState icon="receipt-outline" title="No transactions" message="No transactions found for this period." />
          ) : (
            s.transactions
              .slice()
              .reverse()
              .map((t, i) => {
                const amt = Number(t.amount) || 0;
                const credit = amt >= 0;
                return (
                  <Card key={t._id || i} style={styles.txn}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={type.h3} numberOfLines={1}>
                        {formatTxnType(t.type) || "Transaction"}
                      </Text>
                      {t.description ? (
                        <Text style={[type.small, { fontSize: 12 }]} numberOfLines={2}>
                          {t.description}
                        </Text>
                      ) : null}
                      <Text style={[type.small, { fontSize: 12 }]}>{formatDate(t.createdAt || t.date)}</Text>
                    </View>
                    <Text style={[styles.txnAmount, { color: credit ? colors.success : colors.danger }]}>
                      {credit ? "+" : "-"}
                      {money(Math.abs(amt))}
                    </Text>
                  </Card>
                );
              })
          )}
        </>
      )}
    </Screen>
  );
}

function Line({ label, value, danger, bold }) {
  return (
    <View style={styles.line}>
      <Text style={type.small}>{label}</Text>
      <Text style={[styles.lineValue, danger && { color: colors.danger }, bold && { fontSize: 15 }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  picker: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: 14, marginBottom: 12 },
  hero: { padding: 18 },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  heroValue: { fontSize: 32, fontWeight: "800", color: colors.navy, marginTop: 4 },
  sep: { height: 1, backgroundColor: colors.border, marginVertical: 12 },
  line: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 4, gap: 8 },
  lineValue: { fontSize: 13, fontWeight: "700", color: colors.navy },
  txn: { flexDirection: "row", alignItems: "center", padding: 14, marginBottom: 10 },
  txnAmount: { fontSize: 15, fontWeight: "800", color: colors.success },
  debt: { flexDirection: "row", alignItems: "flex-start", gap: 10, padding: 14, marginTop: 12 },
});
