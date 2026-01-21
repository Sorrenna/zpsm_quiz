// App.js
import "react-native-gesture-handler"; 
import * as React from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  FlatList,
  RefreshControl,
  Image,
  Alert,
} from "react-native";

import _ from "lodash"; // _.shuffle do losowania kolejności
import AsyncStorage from "@react-native-async-storage/async-storage"; // lokalna „baza” w Expo/Snack
import { useFonts } from "expo-font"; // ładowanie własnych fontów
import { useNetInfo } from "@react-native-community/netinfo"; // wykrywanie internetu

import { NavigationContainer, useFocusEffect } from "@react-navigation/native"; // nawigacja + hook fokusowania ekranu
import { createNativeStackNavigator } from "@react-navigation/native-stack"; // stos ekranów
import {
  createDrawerNavigator,
  DrawerContentScrollView,
} from "@react-navigation/drawer"; // drawer + scroll dla własnego menu

import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context"; // bezpieczne marginesy (notch itp.)
import { styles } from "./styles"; // style przeniesione do osobnego pliku

const Drawer = createDrawerNavigator(); // definicja Drawer Navigator
const Stack = createNativeStackNavigator(); // definicja Stack Navigator

/* ======= KONFIG (klucze, URL-e, czasy) ======= */
const STORAGE_KEY = "@quizapp_hasSeenRegulations_v1"; // flaga: czy zaakceptowano regulamin

const TESTS_CACHE_KEY = "@quizapp_cached_tests_v1"; // klucz: zapis testów lokalnie
const TESTS_CACHE_LAST_FETCH_KEY = "@quizapp_cached_tests_last_fetch_v1"; // klucz: kiedy ostatnio pobrano testy
const ONE_DAY_MS = 24 * 60 * 60 * 1000; // 24h w ms (limit „raz dziennie”)

const SPLASH_MIN_MS = 1200; // minimalny czas splash (żeby nie „migał”)

const TESTS_LIST_URL = "https://tgryl.pl/quiz/tests"; // endpoint lista testów
const TEST_DETAILS_URL = (id) => `https://tgryl.pl/quiz/test/${id}`; // endpoint szczegóły testu

const RESULTS_URL = "https://tgryl.pl/quiz/results?last=20"; // endpoint ostatnie wyniki
const POST_RESULT_URL = "https://tgryl.pl/quiz/result"; // endpoint zapis wyniku

const DEFAULT_NICK = "Anna"; // przykładowy nick do wysyłki wyniku

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)); // pomocnicze opóźnienie

// Uniwersalny helper do GET/POST JSON z obsługą błędów HTTP
async function fetchJson(url, options = {}) {
  const res = await fetch(url, options); // wykonanie requestu
  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    throw new Error(`HTTP ${res.status}${txt ? `: ${txt}` : ""}`); // czytelny błąd
  }
  return res.json(); // zwrot JSON
}

/* ======= Normalizacja danych z API (żeby zawsze mieć te same pola) ======= */
function normalizeTests(raw) {
  if (!Array.isArray(raw)) return []; // jeśli API zwróci coś dziwnego
  return raw.map((t) => ({
    id: t.id ?? t._id ?? t.uuid ?? t.testId, // różne możliwe nazwy id
    name: t.name ?? t.title ?? "Test", // nazwa testu
    description: t.description ?? t.desc ?? "", // opis
    tags: Array.isArray(t.tags) ? t.tags.join(",") : t.tags ?? "", // tagi jako string
    level: t.level ?? "", // poziom
  }));
}

function normalizeTasks(raw) {
  const tasks = raw?.tasks; // pytania w szczegółach testu
  if (!Array.isArray(tasks)) return [];
  return tasks.map((t) => {
    const answersRaw = t.answers; // odpowiedzi dla pytania
    const answers = Array.isArray(answersRaw)
      ? answersRaw.map((a) => ({
          content: String(a.content ?? a.text ?? ""), // treść odpowiedzi
          isCorrect: !!(a.isCorrect ?? a.correct ?? false), // czy poprawna
        }))
      : [];

    return {
      question: String(t.question ?? t.content ?? t.text ?? ""), // treść pytania
      answers, // lista odpowiedzi
      duration: Number(t.duration ?? 30), // limit czasu na pytanie
    };
  });
}

/* ======= Losowanie (pytania i odpowiedzi w losowej kolejności) ======= */
function shuffleQuiz(tasks) {
  if (!Array.isArray(tasks)) return [];
  return _.shuffle(tasks).map((t) => ({
    ...t,
    answers: _.shuffle(Array.isArray(t.answers) ? t.answers : []), // mieszamy odpowiedzi
  }));
}

/* ======= „Raz dziennie” — czy już trzeba pobrać nowe testy ======= */
function isFetchDue(lastFetchIso) {
  if (!lastFetchIso) return true; // brak daty = trzeba pobrać
  const last = new Date(lastFetchIso).getTime();
  if (Number.isNaN(last)) return true; // błędna data = pobierz
  return Date.now() - last >= ONE_DAY_MS; // minęło >= 24h
}

/* =========================
   TESTS CONTEXT (globalny stan testów)
   - przechowuje testy w pamięci
   - pobiera i zapisuje do AsyncStorage
   - respektuje offline (NetInfo)
   ========================= */
const TestsContext = React.createContext({
  tests: [],
  isFetchingTests: false,
  lastFetchAt: null,
  isOnline: true,
  refreshTests: async (_opts) => false,
});

// Provider trzyma logikę: cache + auto fetch raz/dzień + offline
function TestsProvider({ children }) {
  const [tests, setTests] = React.useState([]); // aktualna lista testów
  const [isFetchingTests, setIsFetchingTests] = React.useState(false); // czy trwa pobieranie
  const [lastFetchAt, setLastFetchAt] = React.useState(null); // kiedy ostatnio pobrano
  const [hydrated, setHydrated] = React.useState(false); // czy odczyt z cache się zakończył

  // NetInfo: informacje o połączeniu
  const netInfo = useNetInfo();

  // Uznaj online, jeśli nie mamy jednoznacznego sygnału „false”
  const isOnline = React.useMemo(() => {
    if (netInfo.isConnected === false) return false; // brak połączenia
    if (netInfo.isInternetReachable === false) return false; // brak internetu
    return true; // wątpliwe wartości (null) traktujemy jako „ok”
  }, [netInfo.isConnected, netInfo.isInternetReachable]);

  // Zapis do „bazy lokalnej” (AsyncStorage)
  const persistCache = React.useCallback(async (testsToStore, lastFetchIso) => {
    try {
      await AsyncStorage.multiSet([
        [TESTS_CACHE_KEY, JSON.stringify(testsToStore ?? [])], // zapis listy testów
        [TESTS_CACHE_LAST_FETCH_KEY, String(lastFetchIso ?? "")], // zapis daty
      ]);
    } catch {
      // cache jest pomocniczy; UI ma działać nawet jeśli zapis się nie uda
    }
  }, []);

  // Odczyt z „bazy lokalnej” przy starcie
  const loadCacheOnStart = React.useCallback(async () => {
    try {
      const [[, cachedTestsJson], [, cachedLastFetch]] = await AsyncStorage.multiGet([
        TESTS_CACHE_KEY,
        TESTS_CACHE_LAST_FETCH_KEY,
      ]);

      if (cachedTestsJson) {
        const parsed = JSON.parse(cachedTestsJson); // parse JSON z AsyncStorage
        if (Array.isArray(parsed) && parsed.length) {
          setTests(parsed); // ustaw testy z cache (działa też offline)
        }
      }

      if (cachedLastFetch) {
        setLastFetchAt(cachedLastFetch); // ustaw datę ostatniego pobrania
      }
    } catch {
      // jeśli odczyt się nie uda, nadal możemy pobrać z sieci (jeśli jest)
    } finally {
      setHydrated(true); // sygnał: skończyliśmy wczytywanie cache
    }
  }, []);

  // Pobranie testów z serwera + zapis do cache
  const refreshTests = React.useCallback(
    async (opts = { silent: false }) => {
      if (isFetchingTests) return true; // blokada przed równoległym fetch

      // Ochrona offline: nie próbujemy pobierać bez internetu
      if (!isOnline) {
        if (!opts?.silent) {
          Alert.alert(
            "Brak internetu",
            "Nie można pobrać najnowszych testów. Używam zapisanych danych."
          );
        }
        return false;
      }

      setIsFetchingTests(true); // start pobierania
      try {
        const raw = await fetchJson(TESTS_LIST_URL); // GET /quiz/tests
        const normalized = normalizeTests(raw); // ujednolicenie pól
        const shuffled = _.shuffle(normalized); // wymóg: losowa kolejność testów

        const nowIso = new Date().toISOString(); // „teraz” jako ISO string
        setTests(shuffled); // aktualizacja listy w aplikacji
        setLastFetchAt(nowIso); // aktualizacja daty pobrania

        await persistCache(shuffled, nowIso); // zapis do AsyncStorage (lokalna baza)
        return true;
      } catch (e) {
        Alert.alert("Błąd", `Nie udało się pobrać testów: ${String(e?.message ?? e)}`);
        return false;
      } finally {
        setIsFetchingTests(false); // koniec pobierania
      }
    },
    [isFetchingTests, isOnline, persistCache]
  );

  // 1) Przy starcie aplikacji: wczytaj testy z lokalnej bazy
  React.useEffect(() => {
    loadCacheOnStart();
  }, [loadCacheOnStart]);

  // 2) Po wczytaniu cache: jeśli minęła doba i jesteśmy online -> pobierz nowe
  React.useEffect(() => {
    if (!hydrated) return; // czekamy aż cache będzie wczytany
    if (!isOnline) return; // offline: nie pobieramy, zostają zapisane dane

    if (isFetchDue(lastFetchAt)) {
      refreshTests({ silent: true }); // auto-odświeżenie bez alertu na starcie
    }
  }, [hydrated, isOnline, lastFetchAt, refreshTests]);

  // Wartości udostępniane całej aplikacji (Home, Drawer, itp.)
  const value = React.useMemo(
    () => ({ tests, isFetchingTests, lastFetchAt, isOnline, refreshTests }),
    [tests, isFetchingTests, lastFetchAt, isOnline, refreshTests]
  );

  return <TestsContext.Provider value={value}>{children}</TestsContext.Provider>;
}

/* =============== Splash (loading) =============== */
function SplashScreen() {
  return (
    <SafeAreaView edges={["top", "bottom"]} style={[styles.container, styles.splashContainer]}>
      <Image
        source={require("./assets/snack-icon.png")} // logo
        style={styles.splashLogo}
        resizeMode="contain"
      />
      <Text style={styles.splashTitle}>Quiz App</Text>
      <ActivityIndicator size="large" color="#111" style={{ marginTop: 18 }} />
    </SafeAreaView>
  );
}

/* =============== Prosty header z przyciskiem Drawer =============== */
function SimpleHeader({ title, navigation }) {
  return (
    <SafeAreaView edges={["top"]} style={{ backgroundColor: "#fff" }}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.openDrawer()} style={styles.menuButton}>
          <Text style={styles.menuButtonText}>≡</Text>
        </TouchableOpacity>

        <Text numberOfLines={1} style={styles.headerTitle}>
          {title}
        </Text>

        <View style={styles.headerRightSpacer} />
      </View>
    </SafeAreaView>
  );
}

/* =============== Ekran regulaminu (tylko przy pierwszym uruchomieniu) =============== */
function WelcomeScreen({ navigation, onAccept }) {
  return (
    <SafeAreaView edges={["top", "bottom"]} style={styles.container}>
      <SimpleHeader title="Regulamin" navigation={navigation} />

      <ScrollView contentContainerStyle={styles.welcomeContent}>
        <View style={styles.welcomeHeader}>
          <Text style={styles.welcomeTitle}>Witaj!</Text>
          <Text style={styles.welcomeSubtitle}>
            Zanim zaczniesz, zaakceptuj regulamin aplikacji.
          </Text>
        </View>

        <Text style={styles.welcomeText}>
          1. Korzystanie z aplikacji oznacza akceptację niniejszego regulaminu.{"\n"}
          {"\n"}
          2. Użytkownik zobowiązuje się korzystać z aplikacji zgodnie z jej przeznaczeniem oraz nie podejmować działań,
          które mogą zakłócić jej działanie lub naruszać bezpieczeństwo.{"\n"}
          {"\n"}
          3. Użytkownik nie powinien podawać w aplikacji danych wrażliwych (np. haseł, numerów dokumentów, danych finansowych).{"\n"}
          {"\n"}
          4. Aplikacja może ulec zmianie w trakcie rozwoju, a dalsze korzystanie po wprowadzeniu zmian oznacza akceptację
          aktualnej wersji regulaminu.
        </Text>
      </ScrollView>

      <View style={styles.welcomeFooterBar}>
        <TouchableOpacity style={styles.primaryButton} onPress={() => onAccept(navigation)}>
          <Text style={styles.primaryButtonText}>Akceptuję</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

/* =============== Home: lista testów (z cache lub z internetu) =============== */
function HomeScreen({ navigation }) {
  const { tests, isFetchingTests, refreshTests, isOnline } = React.useContext(TestsContext);

  // Gdy ekran staje się aktywny: jeśli brak testów i jest internet -> spróbuj pobrać
  useFocusEffect(
    React.useCallback(() => {
      if (!tests.length && isOnline) refreshTests({ silent: true });
    }, [tests.length, isOnline, refreshTests])
  );

  const initialLoading = isFetchingTests && tests.length === 0; // loading na starcie
  const refreshing = isFetchingTests && tests.length > 0; // „pull-to-refresh”

  // Render pojedynczego testu na liście
  const renderItem = ({ item }) => {
    const { id, name, description: desc, tags } = item;
    return (
      <TouchableOpacity
        style={styles.card}
        onPress={() => {
          if (!id) return Alert.alert("Brak ID", "Ten test nie ma poprawnego identyfikatora.");
          navigation.navigate("TestDetails", { testId: id, name }); // przejście do szczegółów testu
        }}
      >
        <Text style={styles.cardTitle}>{name}</Text>
        {!!tags && <Text style={styles.cardTags}>#{tags}</Text>}
        <Text style={styles.cardText} numberOfLines={2}>
          {desc || "Kliknij, aby zobaczyć szczegóły testu."}
        </Text>
        <Text style={styles.cardSub}>ID: {String(id)}</Text>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView edges={["top", "bottom"]} style={styles.container}>
      <SimpleHeader title="Home" navigation={navigation} />

      {/* Informacja dla użytkownika, że jest offline */}
      {!isOnline && (
        <View style={styles.offlineBanner}>
          <Text style={styles.offlineBannerText}>Tryb offline - wyświetlam zapisane testy.</Text>
        </View>
      )}

      {initialLoading ? (
        // Loader, gdy jeszcze nie ma testów i trwa pobieranie
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color="#111" />
          <Text style={[styles.textBody, { marginTop: 10 }]}>Pobieranie testów...</Text>
        </View>
      ) : (
        // Lista testów + odświeżanie „pull-to-refresh”
        <FlatList
          data={tests}
          keyExtractor={(it, idx) => String(it?.id ?? idx)}
          renderItem={renderItem}
          contentContainerStyle={{ padding: 14 }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => refreshTests({ silent: false })} // manualne pobranie (tylko online)
            />
          }
          ListEmptyComponent={
            // Co pokazujemy, gdy nie ma testów
            <View style={{ padding: 14 }}>
              <Text style={styles.textBody}>
                {isOnline
                  ? "Brak testów do wyświetlenia."
                  : "Brak internetu i brak zapisanych testów w pamięci urządzenia."}
              </Text>

              {/* Przy braku internetu nie pokazujemy przycisku pobierania */}
              {isOnline && (
                <TouchableOpacity
                  style={[styles.secondaryButton, { marginTop: 10 }]}
                  onPress={() => refreshTests({ silent: false })}
                  disabled={isFetchingTests}
                >
                  <Text style={styles.secondaryButtonText}>
                    {isFetchingTests ? "Pobieranie..." : "Pobierz testy"}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}

/* =============== Results: wyniki z serwera (online-only) =============== */
function ResultsScreen({ navigation }) {
  const { isOnline } = React.useContext(TestsContext);

  const [rows, setRows] = React.useState([]); // lista wyników
  const [loading, setLoading] = React.useState(true); // loader
  const [refreshing, setRefreshing] = React.useState(false); // pull-to-refresh

  // Pobieranie wyników: jeśli offline, nie próbujemy
  const load = React.useCallback(async () => {
    if (!isOnline) {
      setRows([]); // offline: czyścimy / pokazujemy brak
      setLoading(false);
      setRefreshing(false);
      return;
    }

    try {
      const raw = await fetchJson(RESULTS_URL); // GET results
      setRows(Array.isArray(raw) ? raw : []);
    } catch (e) {
      Alert.alert("Błąd", String(e?.message ?? e));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [isOnline]);

  // Pobierz wyniki przy wejściu na ekran
  useFocusEffect(
    React.useCallback(() => {
      setLoading(true);
      load();
    }, [load])
  );

  // Ręczne odświeżenie
  const onRefresh = React.useCallback(() => {
    setRefreshing(true);
    load();
  }, [load]);

  return (
    <SafeAreaView edges={["top", "bottom"]} style={styles.container}>
      <SimpleHeader title="Results" navigation={navigation} />

      {!isOnline && (
        <View style={styles.offlineBanner}>
          <Text style={styles.offlineBannerText}>Tryb offline — nie można pobrać wyników.</Text>
        </View>
      )}

      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color="#111" />
          <Text style={[styles.textBody, { marginTop: 10 }]}>Pobieranie wyników...</Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: 14 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        >
          {/* Prosta tabelka wyników */}
          <View style={styles.table}>
            <View style={[styles.tableRow, styles.tableHeaderRow]}>
              <Text style={[styles.tableCell, styles.tableHeaderCell]}>Nick</Text>
              <Text style={[styles.tableCell, styles.tableHeaderCell]}>Score</Text>
              <Text style={[styles.tableCell, styles.tableHeaderCell]}>Total</Text>
              <Text style={[styles.tableCell, styles.tableHeaderCell]}>Type</Text>
            </View>

            {rows.map((r, idx) => (
              <View key={idx} style={styles.tableRow}>
                <Text style={styles.tableCell}>{String(r.nick ?? "")}</Text>
                <Text style={styles.tableCell}>{String(r.score ?? "")}</Text>
                <Text style={styles.tableCell}>{String(r.total ?? "")}</Text>
                <Text style={styles.tableCell}>{String(r.type ?? "")}</Text>
              </View>
            ))}
          </View>

          {!rows.length && (
            <Text style={[styles.textBody, { marginTop: 10 }]}>
              {isOnline ? "Brak wyników." : "Offline — brak danych do wyświetlenia."}
            </Text>
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

/* =============== TestDetails: szczegóły testu (online-only w tej wersji) =============== */
function TestDetailsScreen({ navigation, route }) {
  const { isOnline } = React.useContext(TestsContext);
  const { testId, name } = route.params ?? {}; // id testu z listy

  const [details, setDetails] = React.useState(null); // szczegóły testu z API
  const [loading, setLoading] = React.useState(true); // loader

  React.useEffect(() => {
    let cancelled = false;

    // Offline: nie pobieramy szczegółów; ekran pokaże komunikat
    if (!isOnline) {
      setLoading(false);
      setDetails(null);
      return () => {
        cancelled = true;
      };
    }

    // Online: pobieramy szczegóły testu
    (async () => {
      try {
        const raw = await fetchJson(TEST_DETAILS_URL(testId)); // GET details
        if (!cancelled) setDetails(raw);
      } catch (e) {
        Alert.alert("Błąd", String(e?.message ?? e));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [testId, isOnline]);

  const tasks = normalizeTasks(details); // pytania/odpowiedzi
  const title = details?.name ?? name ?? "Szczegóły testu";

  return (
    <SafeAreaView edges={["top", "bottom"]} style={styles.container}>
      <SimpleHeader title="TestDetails" navigation={navigation} />

      {!isOnline && (
        <View style={styles.offlineBanner}>
          <Text style={styles.offlineBannerText}>Tryb offline — nie można pobrać szczegółów testu.</Text>
        </View>
      )}

      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color="#111" />
          <Text style={[styles.textBody, { marginTop: 10 }]}>Pobieranie szczegółów...</Text>
        </View>
      ) : (
        <ScrollView contentContainerStyle={{ padding: 14 }}>
          <Text style={styles.resultTitle}>{title}</Text>

          {!!details?.description && <Text style={styles.textBody}>{details.description}</Text>}

          <Text style={styles.resultMeta}>
            Liczba pytań: {tasks.length} | Level: {String(details?.level ?? "")}
          </Text>

          {/* START quizu: aktywne tylko online i gdy są pytania */}
          <TouchableOpacity
            style={[
              styles.primaryButton,
              { marginTop: 14 },
              !isOnline || !tasks.length ? styles.primaryButtonDisabled : null,
            ]}
            onPress={() => {
              if (!isOnline) return;
              if (!tasks.length) return Alert.alert("Brak pytań", "Ten test nie zawiera pytań.");
              navigation.navigate("TestRun", {
                testId,
                testName: title,
                tasks: shuffleQuiz(tasks), // losowa kolejność pytań i odpowiedzi
              });
            }}
            disabled={!isOnline || !tasks.length}
          >
            <Text style={styles.primaryButtonText}>START</Text>
          </TouchableOpacity>

          <TouchableOpacity style={[styles.secondaryButton, { marginTop: 10 }]} onPress={() => navigation.goBack()}>
            <Text style={styles.secondaryButtonText}>Wróć</Text>
          </TouchableOpacity>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

/* ============ TestRun: przeprowadzanie quizu (działa offline, bo dane już są przekazane) ============ */
function TestRunScreen({ navigation, route }) {
  const { testId, testName, tasks } = route.params ?? {}; // pytania przekazane z TestDetails
  const total = Array.isArray(tasks) ? tasks.length : 0;

  const [index, setIndex] = React.useState(0); // indeks pytania
  const [score, setScore] = React.useState(0); // liczba poprawnych
  const [timeLeft, setTimeLeft] = React.useState(Number(tasks?.[0]?.duration ?? 30)); // czas na pytanie
  const [picked, setPicked] = React.useState(null); // wybrana odpowiedź
  const [status, setStatus] = React.useState(""); // komunikat (poprawna/błędna/czas)

  const current = tasks?.[index]; // aktualne pytanie

  // Po zmianie pytania resetujemy timer i wybór
  React.useEffect(() => {
    setTimeLeft(Number(current?.duration ?? 30));
    setPicked(null);
    setStatus("");
  }, [index, current?.duration]);

  // Odliczanie czasu (co sekundę)
  React.useEffect(() => {
    if (!current) return;
    if (picked !== null) return; // jeśli już odpowiedziano, nie odliczamy

    if (timeLeft <= 0) {
      setStatus("Czas minął!");
      setTimeout(() => nextQuestion(), 450);
      return;
    }

    const t = setTimeout(() => setTimeLeft((v) => v - 1), 1000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeLeft, picked, current]);

  // Przejście do następnego pytania lub do wyniku
  const nextQuestion = React.useCallback(() => {
    if (index + 1 >= total) {
      navigation.replace("TestResult", { testId, testName, score, total });
    } else {
      setIndex((i) => i + 1);
    }
  }, [index, total, navigation, testId, testName, score]);

  // Kliknięcie odpowiedzi
  const onPick = (answerIdx) => {
    if (picked !== null) return; // blokada wielokrotnego kliknięcia
    setPicked(answerIdx);

    const ans = current?.answers?.[answerIdx];
    const isCorrect = !!ans?.isCorrect;

    if (isCorrect) {
      setScore((s) => s + 1);
      setStatus("Poprawna odpowiedź!");
    } else {
      setStatus("Błędna odpowiedź.");
    }

    setTimeout(() => nextQuestion(), 550); // mała pauza na feedback
  };

  // Jeśli brak pytań
  if (!current) {
    return (
      <SafeAreaView edges={["top", "bottom"]} style={styles.container}>
        <SimpleHeader title="TestRun" navigation={navigation} />
        <View style={styles.centerBox}>
          <Text style={styles.textBody}>Brak pytań.</Text>
        </View>
      </SafeAreaView>
    );
  }

  const progressPct = total ? ((index + 1) / total) * 100 : 0; // procent paska postępu
  const title = testName ?? "Quiz";

  return (
    <SafeAreaView edges={["top", "bottom"]} style={styles.container}>
      <SimpleHeader title={title} navigation={navigation} />

      <View style={styles.screen}>
        <View style={styles.testInfoRow}>
          <Text style={styles.textBody}>Pytanie {index + 1} z {total}</Text>
          <Text style={styles.textBody}>Czas: {timeLeft} s</Text>
        </View>

        <View style={styles.progressBarOuter}>
          <View style={[styles.progressBarInner, { width: `${progressPct}%` }]} />
        </View>

        <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.testScroll}>
          <Text style={styles.questionText}>{current.question}</Text>
          {!!status && <Text style={styles.statusText}>{status}</Text>}

          <View style={styles.answersContainer}>
            {current.answers.map((a, i) => {
              const chosen = picked === i;
              const correct = !!a.isCorrect;

              // Podświetlenie tylko wybranej odpowiedzi po kliknięciu
              let extraStyle = null;
              if (picked !== null && chosen && correct) extraStyle = styles.answerCorrect;
              if (picked !== null && chosen && !correct) extraStyle = styles.answerWrong;

              return (
                <TouchableOpacity
                  key={i}
                  style={[styles.answerButton, extraStyle]}
                  onPress={() => onPick(i)}
                  disabled={picked !== null}
                >
                  <Text style={styles.answerText}>{a.content}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </ScrollView>

        <View style={styles.bottomBar} />
      </View>
    </SafeAreaView>
  );
}

/* =============== TestResult: wynik + wysyłka (online-only) =============== */
function TestResultScreen({ navigation, route }) {
  const { isOnline } = React.useContext(TestsContext);
  const { testId, testName, score, total } = route.params ?? {};

  const [sending, setSending] = React.useState(false); // stan wysyłki
  const [sent, setSent] = React.useState(false); // czy już wysłano

  // Payload do POST /quiz/result
  const payload = React.useMemo(
    () => ({
      nick: DEFAULT_NICK,
      score: Number(score ?? 0),
      total: Number(total ?? 0),
      type: String(testId ?? ""),
    }),
    [score, total, testId]
  );

  // Wysyłka wyniku do serwera
  const send = async () => {
    if (!isOnline) {
      Alert.alert("Brak internetu", "Nie można wysłać wyniku w trybie offline.");
      return;
    }

    setSending(true);
    try {
      await fetchJson(POST_RESULT_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      setSent(true);
      Alert.alert("Sukces", "Wynik został wysłany.");
    } catch (e) {
      Alert.alert("Błąd", String(e?.message ?? e));
    } finally {
      setSending(false);
    }
  };

  return (
    <SafeAreaView edges={["top", "bottom"]} style={styles.container}>
      <SimpleHeader title="TestResult" navigation={navigation} />

      {!isOnline && (
        <View style={styles.offlineBanner}>
          <Text style={styles.offlineBannerText}>Tryb offline — nie można wysłać wyniku.</Text>
        </View>
      )}

      <ScrollView contentContainerStyle={{ padding: 14 }}>
        <Text style={styles.resultTitle}>{testName ?? "Wynik"}</Text>

        <View style={styles.resultBox}>
          <Text style={styles.textBody}>Nick: {payload.nick}</Text>
          <Text style={styles.textBody}>Wynik: {payload.score} / {payload.total}</Text>
        </View>

        <TouchableOpacity
          style={[
            styles.primaryButton,
            { marginTop: 14 },
            sending || sent || !isOnline ? styles.primaryButtonDisabled : null,
          ]}
          onPress={send}
          disabled={sending || sent || !isOnline}
        >
          <Text style={styles.primaryButtonText}>
            {sent ? "Wysłano" : sending ? "Wysyłanie..." : "Wyślij wynik"}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity style={[styles.secondaryButton, { marginTop: 10 }]} onPress={() => navigation.navigate("Home")}>
          <Text style={styles.secondaryButtonText}>Powrót do Home</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

/* =============== Drawer: własne menu + akcje (losuj test / pobierz testy) =============== */
function CustomDrawerContent(props) {
  const { navigation } = props;
  const { tests, isFetchingTests, lastFetchAt, refreshTests, isOnline } = React.useContext(TestsContext);

  // Lista testów w Drawer też w losowej kolejności
  const drawerTests = React.useMemo(() => _.shuffle(tests), [tests, lastFetchAt]);

  // Losowanie dowolnego testu (działa też offline, bo korzysta z pamięci/cache)
  const pickRandomTest = async () => {
    const valid = tests.filter((t) => t?.id);
    if (!valid.length) {
      Alert.alert("Brak testów", "Nie znaleziono testów do wylosowania.");
      return;
    }
    const random = valid[Math.floor(Math.random() * valid.length)];
    navigation.navigate("TestDetails", { testId: random.id, name: random.name });
  };

  return (
    <SafeAreaView edges={["top", "bottom"]} style={styles.drawerContainer}>
      <DrawerContentScrollView {...props} contentContainerStyle={{ flex: 1, padding: 0 }}>
        <View style={{ flex: 1 }}>
          <View style={styles.drawerTop}>
            <Text style={styles.drawerTitle}>Menu</Text>
            <View style={styles.drawerImagePlaceholder} />
          </View>

          <View style={styles.drawerBottom}>
            {/* Banner offline w Drawer */}
            {!isOnline && (
              <View style={[styles.offlineBanner_drawer, { marginBottom: 10 }]}>
                <Text style={styles.offlineBannerText}>Tryb offline</Text>
              </View>
            )}

            {/* Nawigacja */}
            <TouchableOpacity style={styles.drawerButton} onPress={() => navigation.navigate("Home")}>
              <Text style={styles.drawerButtonText}>Home</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.drawerButton} onPress={() => navigation.navigate("Results")}>
              <Text style={styles.drawerButtonText}>Results</Text>
            </TouchableOpacity>

            {/* Akcje */}
            <TouchableOpacity
              style={[styles.drawerActionButton, isFetchingTests ? styles.drawerButtonDisabled : null]}
              onPress={pickRandomTest}
              disabled={isFetchingTests}
            >
              <Text style={styles.drawerActionButtonText}>
                {isFetchingTests ? "Ładowanie..." : "Losuj test"}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.drawerActionButton,
                (isFetchingTests || !isOnline) ? styles.drawerButtonDisabled : null,
              ]}
              onPress={() => refreshTests({ silent: false })}
              disabled={isFetchingTests || !isOnline}
            >
              <Text style={styles.drawerActionButtonText}>
                {!isOnline
                  ? "Brak internetu"
                  : isFetchingTests
                  ? "Pobieranie..."
                  : "Pobierz najnowsze testy"}
              </Text>
            </TouchableOpacity>

            {/* Krótka lista testów w Drawer */}
            <Text style={styles.drawerSectionTitle}>Testy</Text>

            {drawerTests.slice(0, 12).map((t) => (
              <TouchableOpacity
                key={String(t.id)}
                style={styles.drawerTestItem}
                onPress={() => navigation.navigate("TestDetails", { testId: t.id, name: t.name })}
              >
                <Text style={styles.drawerTestName} numberOfLines={1}>
                  {t.name}
                </Text>
              </TouchableOpacity>
            ))}

            {!drawerTests.length && (
              <Text style={styles.drawerHint}>
                {isOnline ? "Brak testów. Użyj „Pobierz najnowsze testy”." : "Offline — brak zapisanych testów."}
              </Text>
            )}
          </View>
        </View>
      </DrawerContentScrollView>
    </SafeAreaView>
  );
}

/* =============== Nawigacja Drawer + ukryte ekrany quizu =============== */
function MainDrawerNavigator() {
  return (
    <Drawer.Navigator
      initialRouteName="Home"
      drawerContent={(props) => <CustomDrawerContent {...props} />}
      screenOptions={{
        headerShown: false, // używamy własnego headera
        drawerStyle: { backgroundColor: "#b3b3b3" },
      }}
    >
      <Drawer.Screen name="Home" component={HomeScreen} />
      <Drawer.Screen name="Results" component={ResultsScreen} />

      {/* Ekrany quizu ukryte w Drawer (żeby nie robić syfu w menu) */}
      <Drawer.Screen name="TestDetails" component={TestDetailsScreen} options={{ drawerItemStyle: { display: "none" } }} />
      <Drawer.Screen name="TestRun" component={TestRunScreen} options={{ drawerItemStyle: { display: "none" } }} />
      <Drawer.Screen name="TestResult" component={TestResultScreen} options={{ drawerItemStyle: { display: "none" } }} />
    </Drawer.Navigator>
  );
}

/* =============== Stack: Welcome (pierwszy start) + Main =============== */
function RootNavigator({ isFirstLaunch, onAccept }) {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      {/* Tylko jeśli nie zaakceptowano regulaminu */}
      {isFirstLaunch ? (
        <Stack.Screen name="Welcome">
          {(props) => <WelcomeScreen {...props} onAccept={onAccept} />}
        </Stack.Screen>
      ) : null}

      <Stack.Screen name="Main" component={MainDrawerNavigator} />
    </Stack.Navigator>
  );
}

/* =============== APP: ładowanie fontów + splash + regulamin =============== */
export default function App() {
  // Ładowanie dwóch fontów z assets
  const [fontsLoaded] = useFonts({
    Pacifico: require("./assets/Pacifico-Regular.ttf"),
    SofiaSans: require("./assets/SofiaSans-Regular.ttf"),
  });

  const [bootDone, setBootDone] = React.useState(false); // zakończenie startu
  const [isFirstLaunch, setIsFirstLaunch] = React.useState(false); // czy pokazać regulamin

  // Start: sprawdzenie flagi regulaminu + splash minimalny
  React.useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const [flag] = await Promise.all([
          AsyncStorage.getItem(STORAGE_KEY), // czy zaakceptowano regulamin
          sleep(SPLASH_MIN_MS), // minimalny czas splash
        ]);

        if (cancelled) return;
        setIsFirstLaunch(!flag); // jeśli brak flagi -> pierwszy start
      } catch {
        if (!cancelled) setIsFirstLaunch(true); // w razie błędu traktujemy jak pierwszy start
      } finally {
        if (!cancelled) setBootDone(true); // koniec bootowania
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  // Akceptacja regulaminu: zapis flagi i przejście do Main
  const acceptRegulations = async (navigation) => {
    try {
      await AsyncStorage.setItem(STORAGE_KEY, "1");
    } finally {
      setIsFirstLaunch(false);
      navigation.replace("Main");
    }
  };

  // Aplikacja jest gotowa, gdy fonty są załadowane i bootDone=true
  const ready = fontsLoaded && bootDone;

  return (
    <SafeAreaProvider>
      {!ready ? (
        <SplashScreen /> // jeśli niegotowe -> splash
      ) : (
        <TestsProvider>
          {/* Provider testów musi „owijać” nawigację, żeby Home/Drawer miały dostęp */}
          <NavigationContainer>
            <RootNavigator isFirstLaunch={isFirstLaunch} onAccept={acceptRegulations} />
          </NavigationContainer>
        </TestsProvider>
      )}
    </SafeAreaProvider>
  );
}

