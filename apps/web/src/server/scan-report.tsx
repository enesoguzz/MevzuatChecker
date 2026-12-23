import "server-only";
import path from "node:path";
import { Document, Font, Page, renderToBuffer, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { ScanTarget, StoredScanResult } from "@uyumkontrol/content";
import type { OverallStatus } from "@uyumkontrol/shared";
import { getFormatter, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { summarizeScan, type FindingGroup } from "@/components/scan/summary";

/**
 * Tarama sonucunun PDF raporu. Yalnızca kayıtlı sonucu (`StoredScanResult`) yazar: yeniden
 * değerlendirme yapmaz, yorum eklemez.
 */

/** Bulgu başına config satırları gösterilen yer sayısı; kalanlar adıyla listelenir. */
const DETAILED_TARGETS = 20;

const COLOR: Record<OverallStatus, string> = {
  non_compliant: "#dc2626",
  risky: "#b45309",
  conditional: "#0369a1",
  compliant: "#047857",
  not_evaluated: "#475569",
};

let fontsReady = false;
function registerFonts() {
  if (fontsReady) return;
  const file = (name: string) =>
    path.join(process.cwd(), "node_modules/dejavu-fonts-ttf/ttf", `${name}.ttf`);
  Font.register({
    family: "Sans",
    fonts: [{ src: file("DejaVuSans") }, { src: file("DejaVuSans-Bold"), fontWeight: 700 }],
  });
  Font.register({ family: "Mono", src: file("DejaVuSansMono") });
  // Sözcükler hecelenmez (varsayılan heceleme İngilizcedir); yalnızca satıra sığmayanlar bölünür.
  Font.registerHyphenationCallback((word) =>
    word.length > 60 ? (word.match(/.{1,60}/gsu) ?? [word]) : [word],
  );
  fontsReady = true;
}

const s = StyleSheet.create({
  page: {
    fontFamily: "Sans",
    fontSize: 9,
    lineHeight: 1.45,
    color: "#0f172a",
    paddingTop: 40,
    paddingBottom: 52,
    paddingHorizontal: 42,
  },
  title: { fontSize: 18, fontWeight: 700, lineHeight: 1.3 },
  h2: { fontSize: 13, fontWeight: 700, marginTop: 20, marginBottom: 6 },
  h3: { fontSize: 10.5, fontWeight: 700 },
  label: { fontSize: 7.5, fontWeight: 700, color: "#475569", marginTop: 6, marginBottom: 1 },
  muted: { color: "#475569" },
  small: { fontSize: 7.5, color: "#475569" },
  notice: { marginTop: 10, padding: 8, backgroundColor: "#fffbeb", color: "#451a03", fontSize: 8 },
  row: { flexDirection: "row" },
  tableRow: {
    flexDirection: "row",
    borderBottomWidth: 0.5,
    borderBottomColor: "#cbd5e1",
    paddingVertical: 4,
  },
  finding: { marginTop: 12, paddingLeft: 10, borderLeftWidth: 3 },
  code: {
    fontFamily: "Mono",
    fontSize: 7,
    backgroundColor: "#f1f5f9",
    paddingHorizontal: 6,
    paddingVertical: 3,
    marginTop: 2,
    marginBottom: 4,
  },
  footer: {
    position: "absolute",
    left: 42,
    right: 42,
    top: 806,
    fontSize: 7,
    color: "#64748b",
  },
});

function List({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null;
  return (
    <View>
      <Text style={s.label} minPresenceAhead={14}>
        {title}
      </Text>
      {items.map((x) => (
        <View key={x} style={s.row}>
          <Text style={{ width: 10 }}>•</Text>
          <Text style={{ flex: 1 }}>{x}</Text>
        </View>
      ))}
    </View>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={s.row}>
      <Text style={[s.muted, { width: 120 }]}>{label}</Text>
      <Text style={{ flex: 1 }}>{children}</Text>
    </View>
  );
}

function ConfigLines({ target }: { target: ScanTarget }) {
  if (target.lines.length === 0) return null;
  return (
    <View style={s.code}>
      {target.lines.map((l) => (
        <View key={l.n} style={s.row}>
          <Text style={{ width: 30, color: "#64748b" }}>{l.n}</Text>
          {/* Baştaki boşluklar korunur: config girintisi anlam taşır. */}
          <Text style={{ flex: 1 }}>{l.text.replace(/^ +/, (m) => "\u00a0".repeat(m.length))}</Text>
        </View>
      ))}
    </View>
  );
}

export interface ScanReportInput {
  scan: {
    vendor: string;
    fileName: string;
    hostname: string | null;
    osVersion: string | null;
    reference: string | null;
    user: { name: string };
    stored: StoredScanResult;
  };
  orgName: string;
  demo: boolean;
  locale: string;
}

export async function renderScanReport({
  scan,
  orgName,
  demo,
  locale,
}: ScanReportInput): Promise<Buffer> {
  registerFonts();
  const t = await getTranslations({ locale, namespace: "Scan" });
  const tOutcome = await getTranslations({ locale, namespace: "Outcome" });
  const tCheck = await getTranslations({ locale, namespace: "Check.result" });
  const tApp = await getTranslations({ locale, namespace: "App" });
  const format = await getFormatter({ locale });
  const { stored } = scan;
  const { problems, compliant, undetermined, unmatched, skipped } = summarizeScan(stored);
  const date = (iso: string | null) =>
    iso ? format.dateTime(new Date(iso), { dateStyle: "medium", timeStyle: "short" }) : "—";
  const name = (x: Pick<ScanTarget, "kind" | "name">) =>
    x.kind === "policy" ? t("policyName", { id: x.name }) : x.name;
  const device = scan.hostname ?? t("unnamed");

  const outcome = (o: OverallStatus) => (
    <Text style={{ color: COLOR[o], fontWeight: 700 }}>{tOutcome(o)}</Text>
  );

  const finding = ({ finding: f, targets }: FindingGroup, i: number) => (
    <View key={f.ruleId} style={[s.finding, { borderLeftColor: COLOR[f.outcome] }]}>
      <View wrap={false}>
        <Text style={s.h3}>
          {i + 1}. {f.control.title}
        </Text>
        <Text style={s.muted}>
          {outcome(f.outcome)} · {stored.operations[targets[0]!.operationCode]?.deviceType} ·{" "}
          {f.control.category}
        </Text>
      </View>
      <List title={tCheck("todo")} items={f.mustDo} />
      <List title={tCheck("dont")} items={f.mustNotDo} />
      <List title={tCheck("evidence")} items={f.evidenceRequired} />
      <List
        title={tCheck("articlesOf")}
        items={f.articles.map((a) => `${a.regulationCode} ${a.number} — ${a.title}`)}
      />
      {targets.slice(0, DETAILED_TARGETS).map((x, n) => (
        <View key={`${x.kind}:${x.name}`} wrap={false}>
          {n === 0 && <Text style={s.label}>{t("result.targets", { count: targets.length })}</Text>}
          <Text>
            <Text style={{ fontWeight: 700 }}>{name(x)}</Text>
            {x.detail && ` · ${x.detail}`}
          </Text>
          <ConfigLines target={x} />
          {x.defaults.length > 0 && (
            <Text style={s.small}>
              {t("result.defaults")}: {x.defaults.join(", ")}
            </Text>
          )}
        </View>
      ))}
      {targets.length > DETAILED_TARGETS && (
        <Text>
          {t("report.linesLimited", {
            shown: DETAILED_TARGETS,
            names: targets.slice(DETAILED_TARGETS).map(name).join(", "),
          })}
        </Text>
      )}
    </View>
  );

  return renderToBuffer(
    <Document title={`${t("report.title")} — ${device}`} author="UyumKontrol" language={locale}>
      <Page size="A4" style={s.page}>
        <Text style={[s.footer, { textAlign: "left" }]} fixed>
          UyumKontrol · {device} · {date(stored.evaluatedAt)}
        </Text>
        <Text
          style={[s.footer, { textAlign: "right" }]}
          fixed
          render={({ pageNumber, totalPages }) =>
            t("report.page", { page: pageNumber, total: totalPages })
          }
        />
        <Text style={s.title}>{t("report.title")}</Text>
        <Text style={[s.muted, { marginBottom: 10 }]}>{device}</Text>
        <Fact label={t("report.org")}>{orgName}</Fact>
        <Fact label={t("report.device")}>
          {device} · {t(`vendor.${scan.vendor}` as "vendor.fortios")} {scan.osVersion ?? ""}
        </Fact>
        <Fact label={t("report.file")}>{scan.fileName}</Fact>
        {scan.reference && <Fact label={t("report.reference")}>{scan.reference}</Fact>}
        <Fact label={t("report.scannedBy")}>{scan.user.name}</Fact>
        <Fact label={t("report.evaluatedAt")}>{date(stored.evaluatedAt)}</Fact>
        <Fact label={t("report.regulations")}>
          {stored.orgProfile.regulations.join(", ") || "—"}
        </Fact>
        {demo && <Text style={s.notice}>{tApp("demoNotice")}</Text>}

        <View
          style={{
            marginTop: 12,
            padding: 10,
            borderWidth: 1.5,
            borderColor: COLOR[stored.overallStatus],
          }}
        >
          <Text style={s.small}>{tCheck("overall")}</Text>
          <Text
            style={{
              fontSize: 16,
              fontWeight: 700,
              lineHeight: 1.3,
              color: COLOR[stored.overallStatus],
            }}
          >
            {tOutcome(stored.overallStatus)}
          </Text>
          <Text>{t(`result.explain.${stored.overallStatus}`)}</Text>
          <Text>
            {t("result.counts", {
              targets: stored.targets.length,
              problems: problems.length,
              unknown: undetermined.length,
            })}
          </Text>
        </View>

        {problems.length > 0 ? (
          <>
            <Text style={s.h2} minPresenceAhead={50}>
              {t("report.problemList")}
            </Text>
            <View style={[s.tableRow, s.small]}>
              <Text style={{ width: 20 }}> </Text>
              <Text style={{ flex: 1 }}>{t("report.control")}</Text>
              <Text style={{ width: 90 }}>{t("report.result")}</Text>
              <Text style={{ width: 40, textAlign: "right" }}>{t("report.places")}</Text>
            </View>
            {problems.map((g, i) => (
              <View key={g.finding.ruleId} style={s.tableRow} wrap={false}>
                <Text style={{ width: 20 }}>{i + 1}</Text>
                <Text style={{ flex: 1, paddingRight: 8 }}>{g.finding.control.title}</Text>
                <View style={{ width: 90 }}>{outcome(g.finding.outcome)}</View>
                <Text style={{ width: 40, textAlign: "right" }}>{g.targets.length}</Text>
              </View>
            ))}
            <Text style={s.h2} minPresenceAhead={80}>
              {t("report.problems")}
            </Text>
            {problems.map(finding)}
          </>
        ) : (
          <Text style={{ marginTop: 12 }}>{t("result.noProblems")}</Text>
        )}

        {undetermined.length > 0 && (
          <>
            <Text style={s.h2} minPresenceAhead={60}>
              {t("report.undetermined")}
            </Text>
            <Text style={s.muted}>{t("result.undeterminedHint")}</Text>
            {undetermined.map((x) => (
              <View key={`${x.kind}:${x.name}`} style={{ marginTop: 6 }} wrap={false}>
                <Text style={{ fontWeight: 700 }}>{name(x)}</Text>
                {x.unknown.map((u) => (
                  <Text key={u.key}>
                    • {u.label}
                    {u.maybe.length > 0 && ` (${u.maybe.join(", ")})`}: {t(`reason.${u.reason}`)}
                  </Text>
                ))}
                <Text style={s.small}>
                  {t("result.pendingControls")}:{" "}
                  {[
                    ...new Set(
                      x.undetermined.map((id) => stored.undeterminedRules[id]!.control.title),
                    ),
                  ].join(" · ")}
                </Text>
              </View>
            ))}
          </>
        )}

        {compliant.length > 0 && (
          <>
            <Text style={s.h2} minPresenceAhead={30}>
              {t("report.compliant")}
            </Text>
            {compliant.map((g) => (
              <Text key={g.finding.ruleId}>
                • {g.finding.control.title}: {g.targets.map(name).join(", ")}
              </Text>
            ))}
          </>
        )}

        <Text style={s.h2} minPresenceAhead={40}>
          {t("result.outOfScope")}
        </Text>
        <Text style={s.muted}>{t("result.outOfScopeHint")}</Text>
        {stored.unpublished.map((u) => (
          <Text key={u.operationCode}>
            • {t(`operation.${u.operationCode}` as "operation.FW_POLICY_ADD")}:{" "}
            {t("result.unpublished", { count: u.targets })}
          </Text>
        ))}
        {unmatched.length > 0 && (
          <Text>
            • {t("result.unmatched")}: {unmatched.map(name).join(", ")}
          </Text>
        )}
        {[...skipped].map(([reason, list]) => (
          <Text key={reason}>
            • {t(`skip.${reason}` as "skip.shutdown")}: {list.map(name).join(", ")}
          </Text>
        ))}
        {stored.ignoredSections.length > 0 && (
          <Text>
            • {t("result.ignored", { count: stored.ignoredSections.length })}:{" "}
            {stored.ignoredSections.map((x) => x.name).join(", ")}
          </Text>
        )}

        <Text style={s.h2} minPresenceAhead={40}>
          {tCheck("trace")}
        </Text>
        <View style={s.small}>
          <Text>
            {tCheck("ruleVersions")}:{" "}
            {stored.ruleVersions.map((v) => `${v.ruleKey} v${v.version}`).join(", ") || "—"}
          </Text>
          <Text>
            {tCheck("engine")}: {stored.engineVersion} · {t("result.parser")}:{" "}
            {stored.parserVersion} · {tCheck("contentUpdated")}: {date(stored.contentUpdatedAt)}
          </Text>
          {stored.attributions.map((a) => (
            <Text key={a.code}>
              {tCheck("attribution")} — {a.attribution}
            </Text>
          ))}
          <Text style={{ marginTop: 4 }}>{t("report.maskNote")}</Text>
          <Text style={{ marginTop: 4 }}>{tApp("disclaimer")}</Text>
        </View>
      </Page>
    </Document>,
  );
}
