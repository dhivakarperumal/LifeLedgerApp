import Ionicons from "@expo/vector-icons/Ionicons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { LinearGradient } from "expo-linear-gradient";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
    ActivityIndicator,
    Image,
    Pressable,
    RefreshControl,
    ScrollView,
    Text,
    View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle } from "react-native-svg";
import { TopHeader } from "../../Navigations/TopHeader";
import { API_BASE_URL, getShared, getStoredUser } from "../../api";
import ConfirmPopup from "../../components/ConfirmPopup";
import { ButtonLoadingIndicator } from "../../components/ButtonLoadingIndicator";
import { GradientSafeAreaView as SafeAreaView } from "../../components/GradientSafeAreaView";
import { parseLocalDate } from "../../components/dateTimeUtils";
import { Colors } from "../../constants/colors";
import { HOME_QUOTES, HOME_QUOTE_INDEX_KEY } from "../../constants/homeQuotes";
import { useAppLock } from "../../security/AppLockProvider";

type StoredUser = {
  name?: string;
  email?: string;
};

type ExpenseItem = {
  id: number | string;
  title: string;
  category?:
    | string
    | {
        name?: string;
        category_name?: string;
        categoryName?: string;
      };
  category_name?: string;
  categoryName?: string;
  expense_amount?: number | string;
  amount?: number | string;
  expense_date?: string;
  payment_method?: string;
  notes?: string;
  recurring?: string;
};

type IncomeItem = {
  amount?: number | string;
  income_date?: string;
};

type MonthlyOverviewItem = {
  key: string;
  label: string;
  income: number;
  expense: number;
};

type OverviewFilter = "All" | "Today" | "This Week";

type BudgetCategoryItem = {
  label: string;
  amount: number;
  share: number;
  color: string;
};

type CalendarReminder = {
  id: number | string;
  title?: string;
  name?: string;
  reminderDate?: string;
  reminder_date?: string;
  date?: string;
  reminderTime?: string;
  reminder_time?: string;
  status?: string;
};

const memoryMediaBaseUrl = API_BASE_URL.replace(/\/api\/?$/, "");

function getMemoryThumbnail(memory: any) {
  const gallery = Array.isArray(memory.media_gallery) ? memory.media_gallery : [];
  const image = gallery.find((item: any) => {
    const url =
      typeof item === "string"
        ? item
        : String(item.file_url || item.url || item.path || "");
    const type =
      typeof item === "string" ? "" : String(item.file_type || item.type || "");
    return (
      type.toLowerCase().startsWith("image") ||
      /\.(png|jpe?g|gif|webp|bmp)(\?|$)/i.test(url)
    );
  });
  const value =
    typeof image === "string"
      ? image
      : image?.file_url || image?.url || image?.path ||
        (String(memory.media_type || "").toLowerCase().startsWith("image")
          ? memory.media_url
          : "");
  if (!value) return "";
  if (/^(https?:|file:|content:|data:)/i.test(value)) return value;
  return `${memoryMediaBaseUrl}${value.startsWith("/") ? value : `/${value}`}`;
}

const categoryIcons: Record<string, keyof typeof Ionicons.glyphMap> = {
  food: "restaurant-outline",
  travel: "bus-outline",
  fuel: "speedometer-outline",
  bike: "bicycle-outline",
  motorcycle: "bicycle-outline",
  bills: "flash-outline",
  utilities: "flash-outline",
  shopping: "receipt-outline",
  health: "medkit-outline",
  education: "school-outline",
  other: "pricetag-outline",
};

const categoryIconColors: Record<string, { background: string; color: string }> = {
  food: { background: "#FFF0E6", color: "#F97316" },
  travel: { background: "#E6F0FF", color: "#3B82F6" },
  fuel: { background: "#FFF7E0", color: "#C27803" },
  bike: { background: "#EDE9FE", color: "#7C3AED" },
  motorcycle: { background: "#EDE9FE", color: "#7C3AED" },
  bills: { background: "#FEF3C7", color: "#D97706" },
  shopping: { background: "#FEF3C7", color: "#D97706" },
  health: { background: "#ECFDF5", color: "#10B981" },
  education: { background: "#EDE9FE", color: "#7C3AED" },
  other: { background: "#F3F4F6", color: "#6B7280" },
};

function getCategoryIcon(category: string) {
  const normalized = category.trim().toLowerCase();
  if (normalized.includes("travel")) return categoryIcons.travel;
  if (normalized.includes("food")) return categoryIcons.food;
  if (normalized.includes("fuel") || normalized.includes("fule")) {
    return categoryIcons.fuel;
  }
  if (normalized.includes("bike") || normalized.includes("motorcycle")) {
    return categoryIcons.bike;
  }
  if (normalized.includes("bill") || normalized.includes("utilit")) {
    return categoryIcons.bills;
  }
  if (normalized.includes("shopping")) return categoryIcons.shopping;
  return categoryIcons[normalized] || categoryIcons.other;
}

function getCategoryIconColors(category: string) {
  const normalized = category.trim().toLowerCase();
  if (normalized.includes("travel")) return categoryIconColors.travel;
  if (normalized.includes("food")) return categoryIconColors.food;
  if (normalized.includes("fuel") || normalized.includes("fule")) {
    return categoryIconColors.fuel;
  }
  if (normalized.includes("bike") || normalized.includes("motorcycle")) {
    return categoryIconColors.bike;
  }
  if (normalized.includes("shopping")) return categoryIconColors.shopping;
  return categoryIconColors[normalized] || categoryIconColors.other;
}

let hasLoadedHomeOnce = false;

function getTimeGreeting(hour: number) {
  if (hour < 5 || hour >= 21) return "Good night";
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function formatAmount(value: number | string | undefined) {
  const numeric = Number(value || 0);
  return `₹${numeric.toLocaleString("en-IN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })}`;
}

function formatAxisAmount(value: number) {
  if (value >= 1000) return `${Math.round(value / 1000)}K`;
  return String(Math.round(value));
}

function formatDate(dateString?: string) {
  if (!dateString) return "—";
  const date = parseLocalDate(dateString);
  if (!date) return dateString;
  return date.toLocaleDateString("en-IN", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatTimestampDate(value?: string) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-IN", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function dateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function eventDateKey(value?: string) {
  if (!value) return "";
  if (/^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10);
  const date = parseLocalDate(value);
  return date ? dateKey(date) : "";
}

function monthDateKey(value?: string) {
  if (!value) return "";
  if (/^\d{4}-\d{2}/.test(value)) return value.slice(0, 7);
  const date = parseLocalDate(value);
  if (!date) return "";
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function getIncomeRecords(data: any): IncomeItem[] {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.incomes)) return data.incomes;
  if (Array.isArray(data?.data)) return data.data;
  if (Array.isArray(data?.data?.incomes)) return data.data.incomes;
  return [];
}

function getExpenseCategoryName(expense: ExpenseItem) {
  const category = expense.category;
  if (typeof category === "string" && category.trim()) return category.trim();
  if (category && typeof category === "object") {
    const nestedName =
      category.name || category.category_name || category.categoryName;
    if (nestedName?.trim()) return nestedName.trim();
  }
  return (
    expense.category_name?.trim() || expense.categoryName?.trim() || "Other"
  );
}

function getCalendarReminders(data: any): CalendarReminder[] {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.reminders)) return data.reminders;
  if (Array.isArray(data?.data)) return data.data;
  if (Array.isArray(data?.data?.reminders)) return data.data.reminders;
  if (Array.isArray(data?.data?.data)) return data.data.data;
  return [];
}

function SectionHeader({
  title,
  onAction,
}: {
  title: string;
  onAction?: () => void;
}) {
  return (
    <View className="mt-7 mb-3 flex-row items-center justify-between">
      <Text className="text-base font-bold" style={{ color: Colors.textPrimary }}>
        {title}
      </Text>
      {onAction && (
        <Text
          className="text-sm font-semibold"
          style={{ color: Colors.primary }}
          onPress={onAction}
        >
          View All ›
        </Text>
      )}
    </View>
  );
}

function EmptyStateCard({ message }: { message: string }) {
  return (
    <View
      className="rounded-3xl p-5 items-center justify-center border"
      style={{
        backgroundColor: Colors.white,
        borderColor: Colors.border,
        borderStyle: "dashed",
      }}
    >
      <Text
        style={{
          color: Colors.textSecondary,
          fontStyle: "italic",
          fontSize: 13,
        }}
      >
        {message}
      </Text>
    </View>
  );
}

export default function Index() {
  const router = useRouter();
  const { locked, ready } = useAppLock();
  const params = useLocalSearchParams<{ successMessage?: string | string[] }>();
  const insets = useSafeAreaInsets();
  const [currentTime, setCurrentTime] = useState(() => new Date());
  const [userName, setUserName] = useState("there");
  const [homeQuote, setHomeQuote] = useState<string>(HOME_QUOTES[0]);
  const successMessage =
    typeof params.successMessage === "string"
      ? params.successMessage
      : Array.isArray(params.successMessage)
        ? params.successMessage[0] ?? ""
        : "";
  const showSuccessPopup = Boolean(successMessage);
  const dismissSuccessPopup = () =>
    router.setParams({ successMessage: undefined });

  // Data states
  const [isLoading, setIsLoading] = useState(!hasLoadedHomeOnce);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const lastHandledRefreshKey = useRef(refreshKey);
  const [recentTransactions, setRecentTransactions] = useState<ExpenseItem[]>(
    [],
  );
  const [recentMemories, setRecentMemories] = useState<any[]>([]);
  const [recentDiary, setRecentDiary] = useState<any[]>([]);
  const [calendarReminders, setCalendarReminders] = useState<
    CalendarReminder[]
  >([]);
  const [overviewFilter, setOverviewFilter] = useState<OverviewFilter>("All");
  const [overviewCharts, setOverviewCharts] = useState<
    Record<OverviewFilter, MonthlyOverviewItem[]>
  >({ All: [], Today: [], "This Week": [] });
  const [monthlyBudget, setMonthlyBudget] = useState(0);
  const [budgetLoaded, setBudgetLoaded] = useState(false);
  const [budgetCategories, setBudgetCategories] = useState<
    BudgetCategoryItem[]
  >([]);

  const [overview, setOverview] = useState({
    totalSpent: 0,
    todaySpent: 0,
    thisMonth: 0,
    thisWeek: 0,
  });
  const [topCategories, setTopCategories] = useState<
    { label: string; value: number; percentage: number; color: string }[]
  >([]);

  useEffect(() => {
    const interval = setInterval(() => setCurrentTime(new Date()), 60_000);
    return () => clearInterval(interval);
  }, []);

  useFocusEffect(
    useCallback(() => {
      let isActive = true;

      void getStoredUser().then((user: StoredUser | null) => {
        if (!isActive) return;

        const name = user?.name?.trim();
        const emailName = user?.email?.split("@")[0]?.trim();
        setUserName(name || emailName || "there");
      });

      return () => {
        isActive = false;
      };
    }, []),
  );

  useFocusEffect(
    useCallback(() => {
      let isActive = true;

      const rotateQuote = async () => {
        const storedIndex = await AsyncStorage.getItem(
          HOME_QUOTE_INDEX_KEY,
        ).catch(() => null);
        const parsedIndex = Number.parseInt(storedIndex ?? "", 10);
        const previousIndex =
          Number.isInteger(parsedIndex) &&
          parsedIndex >= 0 &&
          parsedIndex < HOME_QUOTES.length
            ? parsedIndex
            : -1;
        const nextIndex = (previousIndex + 1) % HOME_QUOTES.length;

        if (!isActive) return;

        setHomeQuote(HOME_QUOTES[nextIndex]);
        void AsyncStorage.setItem(
          HOME_QUOTE_INDEX_KEY,
          String(nextIndex),
        ).catch(() => undefined);
      };

      void rotateQuote();

      return () => {
        isActive = false;
      };
    }, []),
  );

  useFocusEffect(
    useCallback(() => {
      if (!ready || locked) return;
      let isActive = true;

      const fetchData = async () => {
        try {
          if (!hasLoadedHomeOnce) setIsLoading(true);
          const forceRefresh = refreshKey !== lastHandledRefreshKey.current;
          lastHandledRefreshKey.current = refreshKey;
          const requestOptions = { forceRefresh };
          void getShared("/incomes/monthly-budget", requestOptions)
            .then(
              (response: {
                data?: {
                  monthly_budget?: number | string | null;
                  data?: { monthly_budget?: number | string | null };
                };
              }) => {
              if (!isActive) return;
              const value = Number(
                response.data?.monthly_budget ??
                  response.data?.data?.monthly_budget ??
                  0,
              );
              setMonthlyBudget(Number.isFinite(value) ? Math.max(value, 0) : 0);
              setBudgetLoaded(true);
              },
            )
            .catch((error: unknown) => {
              const isAppLockRequired =
                typeof error === "object" &&
                error !== null &&
                "status" in error &&
                error.status === 423 &&
                "data" in error &&
                typeof error.data === "object" &&
                error.data !== null &&
                "code" in error.data &&
                error.data.code === "APP_LOCK_REQUIRED";
              if (!isAppLockRequired) {
                console.error("Failed to fetch monthly budget:", error);
              }
              if (isActive) setBudgetLoaded(true);
            });
          const [expensesRes, incomesRes] = await Promise.allSettled([
            getShared("/expenses", requestOptions),
            getShared("/incomes", requestOptions),
          ]);

          if (!isActive) return;

          // Parse Responses
          const expensesData: ExpenseItem[] =
            expensesRes.status === "fulfilled" &&
            Array.isArray(expensesRes.value?.data)
              ? expensesRes.value.data
              : expensesRes.status === "fulfilled" &&
                  Array.isArray(expensesRes.value?.data?.data)
                ? expensesRes.value.data.data
                : expensesRes.status === "fulfilled" &&
                    Array.isArray(expensesRes.value?.data?.expenses)
                  ? expensesRes.value.data.expenses
                  : [];

          const incomeData =
            incomesRes.status === "fulfilled"
              ? getIncomeRecords(incomesRes.value.data)
              : [];

          // Process expenses stats
          const now = new Date();
          const currentMonth = now.getMonth();
          const currentYear = now.getFullYear();

          const startOfWeek = new Date(now);
          startOfWeek.setDate(now.getDate() - now.getDay());
          startOfWeek.setHours(0, 0, 0, 0);

          let totalSpent = 0;
          let todaySpent = 0;
          let thisMonthSpent = 0;
          let thisWeekSpent = 0;
          const monthlyCategoryTotals: Record<string, number> = {};
          const currentMonthKey = `${currentYear}-${String(currentMonth + 1).padStart(2, "0")}`;

          const monthlyData = Array.from({ length: 6 }, (_, index) => {
            const monthDate = new Date(
              currentYear,
              currentMonth - 5 + index,
              1,
            );
            return {
              key: `${monthDate.getFullYear()}-${String(monthDate.getMonth() + 1).padStart(2, "0")}`,
              label: monthDate.toLocaleDateString("en-US", { month: "short" }),
              income: 0,
              expense: 0,
            };
          });
          const monthlyDataByKey = new Map(
            monthlyData.map((month) => [month.key, month]),
          );
          const weeklyData = Array.from({ length: 7 }, (_, index) => {
            const day = new Date(startOfWeek);
            day.setDate(startOfWeek.getDate() + index);
            return {
              key: dateKey(day),
              label: day.toLocaleDateString("en-US", { weekday: "short" }),
              income: 0,
              expense: 0,
            };
          });
          const weeklyDataByKey = new Map(
            weeklyData.map((day) => [day.key, day]),
          );

          const categoryTotals: Record<string, number> = {};

          expensesData.forEach((exp) => {
            const amount = Number(exp.expense_amount ?? exp.amount ?? 0);
            if (isNaN(amount)) return;

            totalSpent += amount;

            const expenseDateValue = eventDateKey(exp.expense_date);
            if (expenseDateValue === dateKey(now)) {
              todaySpent += amount;
            }

            if (exp.expense_date) {
              const expDate = parseLocalDate(exp.expense_date);
              if (expDate) {
                if (
                  expDate.getMonth() === currentMonth &&
                  expDate.getFullYear() === currentYear
                ) {
                  thisMonthSpent += amount;
                }
                if (expDate >= startOfWeek) {
                  thisWeekSpent += amount;
                }
              }
            }

            const cat = getExpenseCategoryName(exp);
            categoryTotals[cat] = (categoryTotals[cat] || 0) + amount;
            if (monthDateKey(exp.expense_date) === currentMonthKey) {
              monthlyCategoryTotals[cat] =
                (monthlyCategoryTotals[cat] || 0) + amount;
            }

            const month = monthlyDataByKey.get(monthDateKey(exp.expense_date));
            if (month) month.expense += amount;
            const day = weeklyDataByKey.get(eventDateKey(exp.expense_date));
            if (day) day.expense += amount;
          });

          incomeData.forEach((income) => {
            const amount = Number(income.amount ?? 0);
            if (!Number.isFinite(amount)) return;
            const month = monthlyDataByKey.get(
              monthDateKey(income.income_date),
            );
            if (month) month.income += amount;
            const day = weeklyDataByKey.get(eventDateKey(income.income_date));
            if (day) day.income += amount;
          });

          const todayData = weeklyDataByKey.get(dateKey(now));
          setOverviewCharts({
            All: monthlyData,
            Today: [
              {
                key: dateKey(now),
                label: "Today",
                income: todayData?.income ?? 0,
                expense: todayData?.expense ?? 0,
              },
            ],
            "This Week": weeklyData,
          });
          const budgetColors = ["#78965F", "#4D8762", "#EAB45B", "#67A6C2"];
          setBudgetCategories(
            Object.entries(monthlyCategoryTotals)
              .sort((a, b) => b[1] - a[1])
              .slice(0, 4)
              .map(([label, amount], index) => ({
                label,
                amount,
                share:
                  thisMonthSpent > 0
                    ? Math.round((amount / thisMonthSpent) * 100)
                    : 0,
                color: budgetColors[index] || Colors.primary,
              })),
          );

          setOverview({
            totalSpent,
            todaySpent,
            thisMonth: thisMonthSpent,
            thisWeek: thisWeekSpent,
          });

          // Top categories
          const catColors = [Colors.primary, Colors.olive, Colors.primaryLight];
          const sortedCats = Object.entries(categoryTotals)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 4)
            .map(([label, value], idx) => ({
              label,
              value,
              percentage:
                totalSpent > 0 ? Math.round((value / totalSpent) * 100) : 0,
              color: catColors[idx] || Colors.textSecondary,
            }));

          setTopCategories(sortedCats);

          const currentDateKey = dateKey(now);
          setRecentTransactions(
            [...expensesData]
              .sort((left, right) =>
                eventDateKey(right.expense_date).localeCompare(
                  eventDateKey(left.expense_date),
                ),
              )
              .slice(0, 3),
          );
          hasLoadedHomeOnce = true;
          setIsLoading(false);
          setIsRefreshing(false);

          const secondaryDataRequest = Promise.allSettled([
            getShared("/memories", requestOptions),
            getShared("/diary", requestOptions),
            getShared("/calendar/reminders", requestOptions),
          ]);
          const [memoriesRes, diaryRes, remindersRes] =
            await secondaryDataRequest;
          if (!isActive) return;

          const memoriesData =
            memoriesRes.status === "fulfilled" &&
            Array.isArray(memoriesRes.value?.data)
                ? memoriesRes.value.data
                : memoriesRes.status === "fulfilled" &&
                    Array.isArray(memoriesRes.value?.data?.data)
                  ? memoriesRes.value.data.data
                  : memoriesRes.status === "fulfilled" &&
                      Array.isArray(memoriesRes.value?.data?.memories)
                    ? memoriesRes.value.data.memories
                    : [];

          const diaryData =
            diaryRes.status === "fulfilled" &&
            Array.isArray(diaryRes.value?.data)
                ? diaryRes.value.data
                : diaryRes.status === "fulfilled" &&
                    Array.isArray(diaryRes.value?.data?.data)
                  ? diaryRes.value.data.data
                  : diaryRes.status === "fulfilled" &&
                      Array.isArray(diaryRes.value?.data?.entries)
                    ? diaryRes.value.data.entries
                    : [];

          setRecentMemories(
            memoriesData
              .filter(
                (memory: any) =>
                  eventDateKey(memory.memory_date || memory.created_at) ===
                  currentDateKey,
              )
              .slice(0, 3),
          );
          setRecentDiary(
            diaryData
              .filter(
                (diary: any) =>
                  eventDateKey(diary.entry_date || diary.created_at) ===
                  currentDateKey,
              )
              .slice(0, 3),
          );
          setCalendarReminders(
            remindersRes.status === "fulfilled"
              ? getCalendarReminders(remindersRes.value.data)
              : [],
          );
        } catch (error) {
          console.error("Failed to fetch home data:", error);
        } finally {
          if (isActive) {
            hasLoadedHomeOnce = true;
            setIsLoading(false);
            setIsRefreshing(false);
          }
        }
      };

      fetchData();

      return () => {
        isActive = false;
      };
    }, [locked, ready, refreshKey]),
  );

  const dateLabel = currentTime
    .toLocaleDateString("en-US", {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
    })
    .toUpperCase();
  const greeting = getTimeGreeting(currentTime.getHours());
  const todayKey = dateKey(currentTime);
  const monthlyOverview = overviewCharts[overviewFilter];
  const todayReminders = calendarReminders.filter((reminder) => {
    const reminderDate =
      reminder.reminderDate ?? reminder.reminder_date ?? reminder.date;
    return (
      eventDateKey(reminderDate) === todayKey &&
      reminder.status?.toLowerCase() !== "completed"
    );
  });
  const largestMonthlyAmount = Math.max(
    0,
    ...monthlyOverview.flatMap(({ income, expense }) => [income, expense]),
  );
  const chartMagnitude = largestMonthlyAmount
    ? 10 ** Math.floor(Math.log10(largestMonthlyAmount))
    : 1000;
  const chartMaximum = largestMonthlyAmount
    ? Math.ceil(largestMonthlyAmount / chartMagnitude) * chartMagnitude
    : 1000;
  const chartTicks = [
    chartMaximum,
    (chartMaximum * 2) / 3,
    chartMaximum / 3,
    0,
  ];
  const budgetUsage =
    monthlyBudget > 0 ? (overview.thisMonth / monthlyBudget) * 100 : 0;
  const budgetRingProgress = Math.min(budgetUsage, 100);
  const budgetRingCircumference = 2 * Math.PI * 31;

  return (
    <SafeAreaView
      edges={["top"]}
      style={{ flex: 1, backgroundColor: Colors.headerStart }}
    >
      <ConfirmPopup
        visible={showSuccessPopup}
        type="success"
        message={successMessage || "Success."}
        onConfirm={dismissSuccessPopup}
        onCancel={dismissSuccessPopup}
      />
      <View style={{ flex: 1, backgroundColor: Colors.contentBackground }}>
        <ScrollView
          style={{ flex: 1 }}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={() => {
                setIsRefreshing(true);
                setRefreshKey((current) => current + 1);
              }}
              colors={[Colors.primary]}
              tintColor={Colors.primary}
            />
          }
          contentContainerStyle={{ paddingBottom: 104 + insets.bottom }}
        >
          <LinearGradient
            colors={Colors.greenGradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              paddingHorizontal: 16,
              paddingTop: 12,
              paddingBottom: 54,
            }}
          >
            <View className="h-11">
              <TopHeader />
            </View>

            <Text
              className="mt-6 text-xs font-semibold"
              style={{ color: Colors.primaryLight, letterSpacing: 1.5 }}
            >
              {dateLabel}
            </Text>
            <Text
              className="mt-2 text-2xl font-bold"
              style={{ color: Colors.white }}
            >
              {greeting},👋
            </Text>
            <Text
              className="text-2xl font-bold"
              style={{ color: Colors.accent }}
            >
              {userName}
            </Text>

            <View
              className="mt-5 flex-row items-center rounded-3xl px-5 py-4"
              style={{ backgroundColor: "rgba(255,255,255,0.12)" }}
            >
              <Text
                className="flex-1 text-base italic"
                style={{ color: Colors.white }}
              >
                “{homeQuote}”
              </Text>
              <Ionicons name="chevron-forward" size={20} color={Colors.white} />
            </View>
          </LinearGradient>

          <View className="-mt-8">
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ paddingHorizontal: 16, gap: 18 }}
            >
              {[
                { icon: "wallet", label: "Expense", route: "/tabs/expenses" },
                { icon: "book", label: "Diary", route: "/tabs/diary" },
                { icon: "image", label: "Memory", route: "/tabs/memories" },
                {
                  icon: "swap-horizontal",
                  label: "Transfer",
                  route: "/transfers",
                },
                { icon: "cash", label: "Income", route: "/income" },
                { icon: "grid", label: "Category", route: "/categories" },
                { icon: "calendar", label: "Event", route: "/events" },
                { icon: "pie-chart", label: "Report", route: "/reports" },
              ].map(({ icon, label, route }) => (
                <Pressable
                  key={label}
                  className="items-center"
                  style={{ width: 60 }}
                  onPress={() => router.push(route as any)}
                >
                  <View
                    className="h-14 w-14 items-center justify-center rounded-2xl"
                    style={{
                      backgroundColor: Colors.bgCard,
                      shadowColor: Colors.primaryDark,
                      shadowOpacity: 0.1,
                      shadowRadius: 10,
                      elevation: 3,
                    }}
                  >
                    <Ionicons
                      name={icon as never}
                      size={22}
                      color={Colors.primary}
                    />
                  </View>
                  <Text
                    className="mt-2 text-center text-[11px] font-semibold"
                    style={{ color: Colors.textPrimary }}
                  >
                    {label}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>

          <View className="px-4">
            {isLoading ? (
              <View style={{ marginTop: 60, alignItems: "center" }}>
                <ActivityIndicator size="large" color={Colors.primary} />
                <Text style={{ marginTop: 12, color: Colors.textSecondary }}>
                  Loading your overview...
                </Text>
              </View>
            ) : (
              <>
                <View className="mt-8">
                  <Text
                    className="text-[18px] font-black leading-none"
                    style={{ color: Colors.textPrimary }}
                  >
                    Overview
                  </Text>

                  <View className="mt-6 flex-row items-start justify-between gap-4">
                    <View className="flex-1">
                      <View
                        className="items-center justify-center rounded-full border border-gray-200 px-5 py-3 shadow-md"
                        style={{
                          backgroundColor: "#f7e1e4",
                        }}
                      >
                        <Text
                          className="text-[10px] font-bold tracking-[1px]"
                          style={{ color: "#d35d69" }}
                        >
                          TODAY SPENT
                        </Text>
                      </View>

                      <Text
                        className="mt-8 w-full text-center  text-[30px] font-black leading-none"
                        style={{ color: Colors.textPrimary }}
                      >
                        ₹{overview.todaySpent || 0}
                      </Text>
                    </View>

                    <View className="flex-1 gap-3">
                      <View
                        className="flex-row items-center rounded-[26px] border border-gray-200 px-4 py-4 shadow-md"
                        style={{ backgroundColor: "#edf3ee" }}
                      >
                        <View
                          className="mr-3 h-11 w-11 items-center justify-center rounded-full"
                          style={{ backgroundColor: "#dcefe0" }}
                        >
                          <Ionicons
                            name="calendar-outline"
                            size={20}
                            color={Colors.primary}
                          />
                        </View>

                        <View className="flex-1">
                          <Text
                            className="text-[9px] font-bold tracking-[1px]"
                            style={{ color: Colors.primary }}
                          >
                            THIS WEEK
                          </Text>
                          <Text
                            className="mt-1 text-[15px] font-black leading-none"
                            style={{ color: Colors.textPrimary }}
                          >
                            ₹{overview.thisWeek || 935}
                          </Text>
                        </View>
                      </View>

                      <View
                        className="flex-row items-center rounded-[26px] border border-gray-200 px-4 py-4 shadow-md"
                        style={{ backgroundColor: "#edf3ee" }}
                      >
                        <View
                          className="mr-3 h-11 w-11 items-center justify-center rounded-full"
                          style={{ backgroundColor: "#dcefe0" }}
                        >
                          <Ionicons
                            name="bar-chart-outline"
                            size={20}
                            color={Colors.primary}
                          />
                        </View>

                        <View className="flex-1">
                          <Text
                            className="text-[9px] font-bold tracking-[1px]"
                            style={{ color: Colors.primary }}
                          >
                            THIS MONTH
                          </Text>
                          <Text
                            className="mt-1 text-[15px] font-black leading-none"
                            style={{ color: Colors.textPrimary }}
                          >
                            ₹{overview.thisMonth || 3518}
                          </Text>
                        </View>
                      </View>
                    </View>
                  </View>
                </View>

                <View
                  className="mt-8 rounded-[28px] bg-white px-5 py-5"
                  style={{ backgroundColor: Colors.white }}
                >
                  <View className="flex-row items-center justify-between">
                    <Text
                      className="text-[12px] font-bold uppercase"
                      style={{ color: Colors.textPrimary }}
                    >
                      Top Categories
                    </Text>
                    <Text
                      className="text-[12px] font-bold uppercase"
                      style={{ color: Colors.primary }}
                    >
                      Analytics
                    </Text>
                  </View>

                  {topCategories.length > 0 ? (
                    <>
                      <View className="mt-5 flex-row overflow-hidden rounded-full">
                        {topCategories.map((category, index) => (
                          <View
                            key={category.label}
                            className="h-3"
                            style={{
                              backgroundColor: category.color,
                              flex: Math.max(category.value, 0.01),
                              borderTopLeftRadius: index === 0 ? 999 : 0,
                              borderBottomLeftRadius: index === 0 ? 999 : 0,
                              borderTopRightRadius:
                                index === topCategories.length - 1 ? 999 : 0,
                              borderBottomRightRadius:
                                index === topCategories.length - 1 ? 999 : 0,
                            }}
                          />
                        ))}
                      </View>

                      <View className="mt-5 flex-row flex-wrap justify-between gap-y-4">
                        {topCategories.map((category) => (
                          <View
                            key={category.label}
                            className="w-[48%] flex-row items-center"
                          >
                            <View
                              className="mr-2 h-4 w-4 rounded-full"
                              style={{ backgroundColor: category.color }}
                            />
                            <Text
                              className="text-[13px] font-medium"
                              style={{ color: Colors.textPrimary }}
                              numberOfLines={1}
                            >
                              {category.label}{" "}
                              <Text
                                className="font-bold"
                                style={{ color: Colors.olive }}
                              >
                                {category.percentage}%
                              </Text>
                            </Text>
                          </View>
                        ))}
                      </View>
                    </>
                  ) : (
                    <Text
                      className="mt-4 text-[13px]"
                      style={{ color: Colors.textSecondary }}
                    >
                      No category data available yet.
                    </Text>
                  )}
                </View>

                <View
                  className="mt-4 rounded-[24px] bg-white px-4 py-4"
                  style={{ backgroundColor: Colors.white }}
                >
                  <View className="flex-row items-center justify-between">
                    <Text
                      className="text-[13px] font-bold"
                      style={{ color: Colors.textPrimary }}
                    >
                      Monthly Overview
                    </Text>
                  </View>

                  <View className="mt-3 flex-row gap-2">
                    {(["All", "Today", "This Week"] as const).map((filter) => {
                      const isSelected = overviewFilter === filter;
                      return (
                        <Pressable
                          key={filter}
                          accessibilityRole="button"
                          accessibilityState={{ selected: isSelected }}
                          onPress={() => setOverviewFilter(filter)}
                          className="flex-1 items-center rounded-full py-1.5"
                          style={{
                            backgroundColor: isSelected
                              ? "#E4EEE5"
                              : "#F2F4F3",
                          }}
                        >
                          <Text
                            className="text-[10px] font-semibold"
                            style={{
                              color: isSelected
                                ? Colors.primary
                                : Colors.textSecondary,
                            }}
                          >
                            {filter}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  <View className="mt-4 flex-row">
                    <View
                      className="mr-2 justify-between"
                      style={{ height: 92, width: 26 }}
                    >
                      {chartTicks.map((tick, index) => (
                        <Text
                          key={index}
                          className="text-[8px]"
                          style={{ color: Colors.textSecondary }}
                        >
                          {formatAxisAmount(tick)}
                        </Text>
                      ))}
                    </View>

                    <View className="flex-1">
                      <View style={{ height: 92 }}>
                        {[0, 1, 2, 3].map((line) => (
                          <View
                            key={line}
                            style={{
                              position: "absolute",
                              top: (92 / 3) * line,
                              left: 0,
                              right: 0,
                              borderTopWidth: 1,
                              borderColor: "#EEF0EF",
                            }}
                          />
                        ))}
                        <View
                          className="absolute bottom-0 left-0 right-0 flex-row items-end justify-around"
                          style={{ height: 86 }}
                        >
                          {monthlyOverview.map((month) => (
                            <View
                              key={month.key}
                              className="flex-1 flex-row items-end justify-center gap-[3px]"
                              style={{ height: 86 }}
                            >
                              <View
                                className="w-[8px] rounded-t-full"
                                style={{
                                  height:
                                    month.income > 0
                                      ? Math.max(
                                          (month.income / chartMaximum) * 86,
                                          3,
                                        )
                                      : 0,
                                  backgroundColor: "#78965F",
                                }}
                              />
                              <View
                                className="w-[8px] rounded-t-full"
                                style={{
                                  height:
                                    month.expense > 0
                                      ? Math.max(
                                          (month.expense / chartMaximum) * 86,
                                          3,
                                        )
                                      : 0,
                                  backgroundColor: "#FF756B",
                                }}
                              />
                            </View>
                          ))}
                        </View>
                      </View>

                      <View className="mt-1 flex-row justify-around">
                        {monthlyOverview.map((month) => (
                          <Text
                            key={month.key}
                            className="flex-1 text-center text-[9px]"
                            style={{ color: Colors.textSecondary }}
                          >
                            {month.label}
                          </Text>
                        ))}
                      </View>
                    </View>
                  </View>

                  <View className="mt-3 flex-row items-center justify-center gap-4">
                    <View className="flex-row items-center">
                      <View
                        className="mr-1.5 h-2 w-2 rounded-full"
                        style={{ backgroundColor: "#78965F" }}
                      />
                      <Text
                        className="text-[10px]"
                        style={{ color: Colors.textPrimary }}
                      >
                        Income
                      </Text>
                    </View>
                    <View className="flex-row items-center">
                      <View
                        className="mr-1.5 h-2 w-2 rounded-full"
                        style={{ backgroundColor: "#FF756B" }}
                      />
                      <Text
                        className="text-[10px]"
                        style={{ color: Colors.textPrimary }}
                      >
                        Expense
                      </Text>
                    </View>
                  </View>
                </View>

                <View
                  className="mt-4 rounded-[24px] bg-white px-4 py-4"
                  style={{ backgroundColor: Colors.white }}
                >
                  <View className="flex-row items-center justify-between">
                    <Text
                      className="text-[14px] font-bold"
                      style={{ color: Colors.textPrimary }}
                    >
                      Monthly Budget
                    </Text>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => router.push("/income")}
                      disabled={!budgetLoaded}
                      className="flex-row items-center rounded-full bg-[#78965F] px-3 py-2"
                    >
                      {budgetLoaded ? (
                        <Ionicons
                          name={monthlyBudget > 0 ? "create-outline" : "add"}
                          size={14}
                          color={Colors.white}
                        />
                      ) : (
                        <ButtonLoadingIndicator size={16} />
                      )}
                      <Text className="ml-1 text-[10px] font-bold text-white">
                        {!budgetLoaded
                          ? "Loading..."
                          : monthlyBudget > 0
                            ? "Edit Budget"
                            : "Add Budget"}
                      </Text>
                    </Pressable>
                  </View>

                  <View className="mt-3 flex-row items-center">
                    <View className="mr-3 items-center justify-center">
                      <Svg width={76} height={76} viewBox="0 0 76 76">
                        <Circle
                          cx={38}
                          cy={38}
                          r={31}
                          fill="none"
                          stroke="#E1E7DF"
                          strokeWidth={7}
                        />
                        <Circle
                          cx={38}
                          cy={38}
                          r={31}
                          fill="none"
                          stroke="#78965F"
                          strokeWidth={7}
                          strokeLinecap="round"
                          strokeDasharray={`${budgetRingCircumference} ${budgetRingCircumference}`}
                          strokeDashoffset={
                            budgetRingCircumference *
                            (1 - budgetRingProgress / 100)
                          }
                          rotation={-90}
                          origin="38, 38"
                        />
                      </Svg>
                      <Text
                        className="absolute text-[13px] font-bold"
                        style={{ color: Colors.textPrimary }}
                      >
                        {monthlyBudget > 0
                          ? `${Math.round(budgetUsage)}%`
                          : "--"}
                      </Text>
                    </View>

                    <View className="flex-1">
                      <Text
                        className="text-[17px] font-extrabold"
                        style={{ color: Colors.textPrimary }}
                      >
                        {formatAmount(overview.thisMonth)}
                      </Text>
                      <Text
                        className="mt-0.5 text-[10px]"
                        style={{ color: Colors.textSecondary }}
                      >
                        {budgetLoaded
                          ? `of ${formatAmount(monthlyBudget)} used`
                          : "Loading monthly budget..."}
                      </Text>
                    </View>
                  </View>

                 
                </View>

                {/* --- Recent Transactions --- */}
                <SectionHeader
                  title="Recent Transactions"
                  onAction={() => router.push("/tabs/expenses")}
                />
                {recentTransactions.length > 0 ? (
                  recentTransactions.map((tx) => {
                    const categoryName = getExpenseCategoryName(tx);
                    const iconName = getCategoryIcon(categoryName);
                    const iconColors = getCategoryIconColors(categoryName);
                    return (
                      <View
                        key={String(tx.id)}
                        className="mb-3 flex-row items-center rounded-3xl p-4"
                        style={{ backgroundColor: Colors.white }}
                      >
                        <View
                          className="mr-4 h-12 w-12 items-center justify-center rounded-full"
                          style={{ backgroundColor: iconColors.background }}
                        >
                          <Ionicons
                            name={iconName}
                            size={21}
                            color={iconColors.color}
                          />
                        </View>
                        <View className="flex-1">
                          <Text
                            className="text-base font-semibold"
                            style={{ color: Colors.textPrimary }}
                            numberOfLines={1}
                          >
                            {tx.title || "Expense"}
                          </Text>
                          <Text
                            className="mt-1 text-sm"
                            style={{ color: Colors.textSecondary }}
                          >
                            {getExpenseCategoryName(tx)} ·{" "}
                            {formatDate(tx.expense_date)}
                          </Text>
                        </View>
                        <Text
                          className="text-base font-bold"
                          style={{ color: Colors.danger }}
                        >
                          - {formatAmount(tx.expense_amount ?? tx.amount ?? 0)}
                        </Text>
                      </View>
                    );
                  })
                ) : (
                  <EmptyStateCard message="No transactions recorded yet." />
                )}

                {/* --- Recent Snaps --- */}
                <SectionHeader
                  title="Recent Snaps"
                  onAction={() => router.push("/tabs/memories")}
                />
                {recentMemories.length > 0 ? (
                  <View>
                    <View className="flex-row justify-between gap-3">
                      {recentMemories.slice(0, 2).map((memory) => {
                        const thumbnail = getMemoryThumbnail(memory);
                        return (
                          <Pressable
                            key={String(memory.id)}
                            accessibilityRole="button"
                            accessibilityLabel={`Open memory ${memory.title || ""}`}
                            onPress={() =>
                              router.push(`/memories/${memory.id}` as any)
                            }
                            className="min-w-0 flex-1"
                          >
                            <View className="h-28 overflow-hidden rounded-2xl bg-[#E3EAE2]">
                              {thumbnail ? (
                                <Image
                                  source={{ uri: thumbnail }}
                                  resizeMode="cover"
                                  className="h-full w-full"
                                />
                              ) : (
                                <View className="h-full w-full items-center justify-center">
                                  <Ionicons
                                    name="image-outline"
                                    size={28}
                                    color={Colors.primary}
                                  />
                                </View>
                              )}
                            </View>
                            <Text
                              className="mt-2 px-1 text-xs font-bold"
                              style={{ color: Colors.textPrimary }}
                              numberOfLines={1}
                            >
                              {memory.title || "Memory"}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="View full memories gallery"
                      onPress={() => router.push("/tabs/memories")}
                      className="mt-3 items-center rounded-xl bg-[#EEF3EF] py-3"
                    >
                      <Text
                        className="text-[10px] font-extrabold tracking-[1px]"
                        style={{ color: Colors.primary }}
                      >
                        VIEW FULL GALLERY
                      </Text>
                    </Pressable>
                  </View>
                ) : (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Add a new memory"
                    accessibilityHint="Opens the form to create a memory"
                    onPress={() =>
                      router.push({
                        pathname: "/memory-form" as any,
                        params: { create: "1" },
                      })
                    }
                    className="items-center rounded-3xl border border-dashed px-4 py-5"
                    style={{
                      backgroundColor: "#FFF8DB",
                      borderColor: "#F2D98A",
                    }}
                  >
                    <View className="mb-2 h-11 w-11 items-center justify-center rounded-full bg-white">
                      <Ionicons
                        name="add"
                        size={25}
                        color={Colors.primary}
                      />
                    </View>
                    <Text
                      className="text-sm font-bold"
                      style={{ color: Colors.textPrimary }}
                    >
                      Add a new memory
                    </Text>
                    <Text
                      className="mt-1 text-xs"
                      style={{ color: Colors.textSecondary }}
                    >
                      Save a special moment to your gallery
                    </Text>
                  </Pressable>
                )}

                {/* --- Diary Spotlight --- */}
                <SectionHeader
                  title="Diary Spotlight"
                  onAction={() => router.push("/tabs/diary")}
                />
                {recentDiary.length > 0 ? (
                  recentDiary.map((diary) => {
                    return (
                      <View
                        key={String(diary.id)}
                        className="mb-3 flex-row items-center rounded-3xl p-4"
                        style={{ backgroundColor: Colors.white }}
                      >
                        <View
                          className="mr-4 h-12 w-12 items-center justify-center rounded-full"
                          style={{ backgroundColor: "#E0F2FE" }}
                        >
                          <Ionicons
                            name="book-outline"
                            size={21}
                            color="#0284C7"
                          />
                        </View>
                        <View className="flex-1">
                          <Text
                            className="text-base font-semibold"
                            style={{ color: Colors.textPrimary }}
                            numberOfLines={1}
                          >
                            {diary.title || "Diary Entry"}
                          </Text>
                          <Text
                            className="mt-1 text-sm"
                            style={{ color: Colors.textSecondary }}
                          >
                            {diary.mood || "No Mood"} ·{" "}
                            {diary.entry_date
                              ? formatDate(diary.entry_date)
                              : formatTimestampDate(diary.created_at)}
                          </Text>
                        </View>
                      </View>
                    );
                  })
                ) : (
                  <LinearGradient
                    colors={["#2F6039", "#173D25"]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={{
                      alignItems: "center",
                      borderRadius: 28,
                      paddingHorizontal: 18,
                      paddingTop: 18,
                      paddingBottom: 16,
                    }}
                  >
                    <View
                      className="mb-3 h-12 w-12 items-center justify-center rounded-full"
                      style={{ backgroundColor: "rgba(255,255,255,0.2)" }}
                    >
                      <Ionicons name="book" size={24} color={Colors.white} />
                    </View>
                    <Text
                      className="mb-4 text-center text-xs font-semibold"
                      style={{ color: "#D3E5D2" }}
                    >
                      You haven&apos;t documented your day yet.
                    </Text>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Write a diary entry"
                      accessibilityHint="Opens the diary page"
                      onPress={() => router.push("/tabs/diary")}
                      className="w-full items-center rounded-full bg-white py-3"
                    >
                      <Text
                        className="text-[11px] font-extrabold tracking-[1px]"
                        style={{ color: "#315A38" }}
                      >
                        WRITE A DIARY
                      </Text>
                    </Pressable>
                  </LinearGradient>
                )}

                {/* --- Today's reminders --- */}
                <SectionHeader
                  title="Reminders for Today"
                  onAction={() => router.push("/calendar")}
                />
                {todayReminders.length > 0 ? (
                  todayReminders.map((reminder) => {
                    const reminderDate =
                      reminder.reminderDate ??
                      reminder.reminder_date ??
                      reminder.date;
                    const reminderTime =
                      reminder.reminderTime ?? reminder.reminder_time;

                    return (
                      <View
                        key={String(reminder.id)}
                        className="mb-3 flex-row items-center rounded-3xl p-4"
                        style={{ backgroundColor: Colors.white }}
                      >
                        <View
                          className="mr-4 h-12 w-12 items-center justify-center rounded-full"
                          style={{ backgroundColor: "#FEF3C7" }}
                        >
                          <Ionicons
                            name="notifications-outline"
                            size={21}
                            color="#D97706"
                          />
                        </View>
                        <View className="flex-1">
                          <Text
                            className="text-base font-semibold"
                            style={{ color: Colors.textPrimary }}
                            numberOfLines={1}
                          >
                            {reminder.title || reminder.name || "Reminder"}
                          </Text>
                          <Text
                            className="mt-1 text-sm"
                            style={{ color: Colors.textSecondary }}
                          >
                            {formatDate(reminderDate)} ·{" "}
                            {reminderTime || "All day"}
                          </Text>
                        </View>
                      </View>
                    );
                  })
                ) : (
                  <View
                    style={{
                      alignItems: "center",
                      borderRadius: 28,
                      borderWidth: 1,
                      borderColor: "#D8E5D5",
                      backgroundColor: "#EAF2E8",
                      paddingHorizontal: 18,
                      paddingTop: 18,
                      paddingBottom: 16,
                    }}
                  >
                    <View
                      className="mb-3 h-12 w-12 items-center justify-center rounded-full"
                      style={{ backgroundColor: "#D8E5D5" }}
                    >
                      <Ionicons
                        name="notifications-outline"
                        size={24}
                        color={Colors.primary}
                      />
                    </View>
                    <Text
                      className="mb-4 text-center text-xs font-semibold"
                      style={{ color: Colors.textPrimary }}
                    >
                      No reminders due today.
                    </Text>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Add a reminder"
                      accessibilityHint="Opens the form to create a reminder"
                      onPress={() =>
                        router.push({
                          pathname: "/calendar",
                          params: { create: "reminder", date: todayKey },
                        })
                      }
                      className="w-full items-center rounded-full py-3"
                      style={{ backgroundColor: Colors.primary }}
                    >
                      <Text
                        className="text-[11px] font-extrabold tracking-[1px]"
                        style={{ color: Colors.white }}
                      >
                        ADD REMINDER
                      </Text>
                    </Pressable>
                  </View>
                )}
              </>
            )}
          </View>
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}
