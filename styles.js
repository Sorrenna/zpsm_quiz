// styles.js
import { StyleSheet } from 'react-native';

export const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#f6f6f6" },
  screen: { flex: 1 },

  textBody: { fontFamily: "SofiaSans", fontSize: 13, color: "#222" },

  /* Offline banner */
  offlineBanner: {
    marginHorizontal: 14,
    marginTop: 10,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#ccc",
    borderRadius: 6,
    paddingVertical: 8,
    paddingHorizontal: 10,
    width: "87%",
  },
    offlineBanner_drawer: {
    marginTop: 10,
    alignSelf: "center",     
    alignItems: "center",    
    backgroundColor: "#f5f5f5",
    borderWidth: 1,
    borderColor: "#888",
    borderRadius: 6,
    paddingVertical: 11,
    paddingHorizontal: 10,
    width: "100%",  
  },
  offlineBannerText: {
    fontFamily: "SofiaSans",
    fontSize: 12,
    color: "#222",
    textAlign: "center",
    fontWeight: "700",
  },

  /* Splash */
  splashContainer: { justifyContent: "center", alignItems: "center" },
  splashLogo: { width: 140, height: 140 },
  splashTitle: { marginTop: 12, fontSize: 22, fontFamily: "Pacifico", letterSpacing: 1 },

  /* Header */
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#ccc",
    backgroundColor: "#fff",
  },
  menuButton: { width: 38, justifyContent: "center", alignItems: "flex-start" },
  menuButtonText: { fontSize: 22, fontFamily: "Pacifico" },
  headerTitle: { flex: 1, fontSize: 20, fontFamily: "Pacifico", textAlign: "center" },
  headerRightSpacer: { width: 38 },

  /* Welcome */
  welcomeHeader: { paddingHorizontal: 14, paddingTop: 14, paddingBottom: 8 },
  welcomeTitle: { fontSize: 22, fontFamily: "Pacifico", letterSpacing: 0.8 },
  welcomeSubtitle: { marginTop: 6, color: "#555", fontSize: 12, fontFamily: "SofiaSans" },
  welcomeContent: { paddingHorizontal: 14, paddingVertical: 10 },
  welcomeText: {
    fontSize: 13,
    lineHeight: 19,
    color: "#222",
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#ccc",
    padding: 12,
    borderRadius: 6,
    fontFamily: "SofiaSans",
  },
  welcomeFooterBar: {
    borderTopWidth: 1,
    borderTopColor: "#ccc",
    paddingHorizontal: 14,
    paddingTop: 10,
    backgroundColor: "#fff",
  },

  /* Buttons */
  primaryButton: {
    backgroundColor: "#111",
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: "center",
  },
  primaryButtonDisabled: { opacity: 0.4 },
  primaryButtonText: { color: "#fff", fontFamily: "SofiaSans", fontSize: 13, fontWeight: "700" },

  secondaryButton: {
    backgroundColor: "#fff",
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#111",
  },
  secondaryButtonText: { color: "#111", fontFamily: "SofiaSans", fontSize: 13, fontWeight: "700" },

  /* Cards */
  card: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#ccc",
    padding: 10,
    marginBottom: 10,
    borderRadius: 6,
  },
  cardTitle: { fontSize: 18, fontFamily: "Pacifico", marginBottom: 4, letterSpacing: 0.5 },
  cardTags: { fontSize: 12, color: "#0077cc", marginBottom: 4, fontFamily: "SofiaSans" },
  cardText: { fontSize: 12, color: "#555", fontFamily: "SofiaSans" },
  cardSub: { marginTop: 6, fontSize: 11, color: "#777", fontFamily: "SofiaSans" },

  /* Test */
  testInfoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  progressBarOuter: {
    height: 10,
    marginHorizontal: 14,
    borderRadius: 6,
    backgroundColor: "#ddd",
    overflow: "hidden",
  },
  progressBarInner: { height: "100%", backgroundColor: "#f1c40f" },
  testScroll: { paddingHorizontal: 14, paddingTop: 12, paddingBottom: 10 },
  questionText: {
    fontSize: 18,
    fontFamily: "Pacifico",
    textAlign: "center",
    marginBottom: 10,
    letterSpacing: 0.4,
  },
  answersContainer: { marginTop: 8 },
  answerButton: {
    borderWidth: 1,
    borderColor: "#999",
    paddingVertical: 11,
    marginBottom: 10,
    alignItems: "center",
    backgroundColor: "#fff",
    borderRadius: 6,
  },
  answerText: { fontSize: 13, fontFamily: "SofiaSans" },
  statusText: { marginBottom: 10, textAlign: "center", fontFamily: "SofiaSans", fontWeight: "700" },
  answerCorrect: { borderColor: "green", borderWidth: 2 },
  answerWrong: { borderColor: "red", borderWidth: 2 },
  bottomBar: { paddingHorizontal: 14, paddingTop: 8, backgroundColor: "#f6f6f6" },

  /* Table */
  table: {
    borderWidth: 1,
    borderColor: "#ccc",
    backgroundColor: "#fff",
    borderRadius: 6,
    overflow: "hidden",
  },
  tableRow: { flexDirection: "row" },
  tableHeaderRow: { backgroundColor: "#e0e0e0" },
  tableCell: {
    flex: 1,
    padding: 8,
    borderRightWidth: 1,
    borderRightColor: "#ccc",
    fontSize: 12,
    fontFamily: "SofiaSans",
  },
  tableHeaderCell: { fontFamily: "SofiaSans", fontWeight: "700" },

  centerBox: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 16 },

  /* Result */
  resultBox: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#ccc",
    borderRadius: 6,
    padding: 12,
  },
  resultTitle: { fontSize: 22, fontFamily: "Pacifico", marginBottom: 8, letterSpacing: 0.6 },
  resultMeta: { color: "#555", marginTop: 4, fontSize: 12, fontFamily: "SofiaSans" },

  /* Drawer */
  drawerContainer: { flex: 1, backgroundColor: "#b3b3b3" },
  drawerTop: {
    paddingTop: 18,
    paddingHorizontal: 16,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: "#999",
    alignItems: "center",
  },
  drawerTitle: { fontSize: 26, fontFamily: "Pacifico", marginBottom: 12, letterSpacing: 1 },
  drawerImagePlaceholder: {
    width: "100%",
    height: 120,
    backgroundColor: "#d8d8d8",
    marginBottom: 18,
    borderRadius: 6,
  },
  drawerBottom: { padding: 16, borderTopWidth: 1, borderTopColor: "#999" },

  drawerButton: {
    backgroundColor: "#f5f5f5",
    paddingVertical: 11,
    marginBottom: 10,
    borderRadius: 6,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#888",
    width: "100%",
  },
  drawerButtonText: { fontSize: 13, fontFamily: "SofiaSans", fontWeight: "700" },

  drawerActionButton: {
    backgroundColor: "#111",
    paddingVertical: 11,
    marginBottom: 10,
    borderRadius: 6,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#111",
    width: "100%",
  },
  drawerActionButtonText: {
    fontSize: 13,
    color: "#fff",
    fontFamily: "SofiaSans",
    fontWeight: "700",
  },
  drawerButtonDisabled: { opacity: 0.5 },

  drawerSectionTitle: {
    marginTop: 8,
    marginBottom: 6,
    fontFamily: "SofiaSans",
    fontWeight: "700",
    fontSize: 13,
    color: "#111",
    textAlign: "center",
  },
  drawerTestItem: {
    backgroundColor: "#f5f5f5",
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "#888",
    marginBottom: 8,
  },
  drawerTestName: {
    fontFamily: "SofiaSans",
    fontSize: 12,
    color: "#111",
  },
  drawerHint: {
    marginTop: 8,
    fontFamily: "SofiaSans",
    fontSize: 12,
    color: "#222",
    textAlign: "center",
  },
});