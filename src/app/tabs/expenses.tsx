import Ionicons from "@expo/vector-icons/Ionicons";
import * as DocumentPicker from "expo-document-picker";
import { LinearGradient } from "expo-linear-gradient";
import { useFocusEffect, useLocalSearchParams, useNavigation, usePathname, useRouter } from "expo-router";
import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useMemo, useState } from "react";
import {
    ActivityIndicator,
    Alert,
    KeyboardAvoidingView,
    LayoutAnimation,
    Linking,
    Modal,
    Platform,
    Pressable,
    RefreshControl,
    ScrollView,
    Text,
    TextInput,
    View,
} from "react-native";
import {
    SafeAreaView as NativeSafeAreaView,
    useSafeAreaInsets,
} from "react-native-safe-area-context";
import api, {
  API_BASE_URL,
  getApiErrorMessage,
  getShared,
  logoutUser,
} from "../../api";
import { AddButton } from "../../components/AddButton";
import { ButtonLoadingIndicator } from "../../components/ButtonLoadingIndicator";
import { ActionIconButton } from "../../components/ActionIconButton";
import { CommonScreenHeader } from "../../components/CommonScreenHeader";

import ConfirmPopup from "../../components/ConfirmPopup";
import {
    createDateRangeSelection,
    isDateInRange,
    type DateRangeSelection,
} from "../../components/DateRangeFilter";
import { DateTimePickerComponent } from "../../components/DateTimePickerComponent";
import { Pagination } from "../../components/Pagination";
import {
    formatLocalDate,
    formatLocalTime,
    parseLocalDate,
    parseLocalDateTime,
    parseLocalDateTimeValue,
} from "../../components/dateTimeUtils";
import {
    DEFAULT_FILTER_STATE,
    type FilterState,
    type SortOption,
    type ViewModeOption,
} from "../../components/filters";
import {
    FormField,
    FormLabel,
} from "../../components/FormControls";
import { GradientSafeAreaView as SafeAreaView } from "../../components/GradientSafeAreaView";
import { PopupSelect } from "../../components/PopupSelect";
import { SearchBar } from "../../components/SearchBar";
import { UploadFilePreview } from "../../components/UploadFilePreview";
import { Colors } from "../../constants/colors";

export type ExpenseItem = {
  id: number | string;
  title: string;
  name?: string;
  category?: unknown;
  category_name?: string;
  expense_category?: unknown;
  expense_amount?: number | string;
  amount?: number | string;
  expense_date?: string | number;
  date?: string | number;
  expense_time?: string | number;
  time?: string | number;
  payment_method?: string;
  paymentMethod?: string;
  notes?: string;
  note?: string;
  location?: string;
  from?: string;
  to?: string;
  transfer_id?: number | string;
  transfer_amount?: number | string;
  recurring?: string;
  attachment?: unknown;
  attachments?: unknown;
  files?: unknown;
  media?: unknown;
  images?: unknown;
  videos?: unknown;
  audio_files?: unknown;
  attachment_url?: string;
  video?: unknown;
  video_url?: string;
  audio?: unknown;
  audio_url?: string;
  receipt?: unknown;
  receipt_url?: string;
  receipt_path?: string;
  receipt_image?: string;
  image?: unknown;
  image_url?: string;
  image_path?: string;
  expense_image?: string;
  attachment_path?: string;
  description?: string;
  created_at?: string;
  createdAt?: string;
  updated_at?: string;
  updatedAt?: string;
};

type ExpenseAttachment = {
  uri: string;
  name: string;
  mimeType?: string;
};

type TransferItem = {
  id: number | string;
  title: string;
  amount?: number | string;
  total_expense?: number | string;
  remaining_amount?: number | string;
  category?: string;
  purpose?: string;
};

type IncomeSource = {
  id: number | string;
  title: string;
  amount?: number | string;
  remaining_amount?: number | string;
};

type PickedAttachment = {
  uri: string;
  name: string;
  mimeType: string;
  size?: number;
};

type ExpenseForm = {
  title: string;
  expense_amount: string;
  transfer_id: string;
  transfer_amount: string;
  category: string;
  from: string;
  to: string;
  payment_method: string;
  date: string;
  time: string;
  notes: string;
  location: string;
};

const fallbackCategories = [
  "Food",
  "Travel",
  "Bills",
  "Shopping",
  "Health",
  "Education",
  "Other",
];
const expensesPerPage = 10;

const paymentTypeOptions = [
  "Cash",
  "UPI",
  "Card",
  "Bank Transfer",
  "Wallet",
];

/** Category accent colours used by expense badges */
const categoryAccents: Record<string, { bg: string; color: string }> = {
  Food: { bg: "#FFF0E6", color: "#F97316" },
  Travel: { bg: "#E6F0FF", color: "#3B82F6" },
  Fuel: { bg: "#FFF7E0", color: "#C27803" },
  Bike: { bg: "#EDE9FE", color: "#7C3AED" },
  Motorcycle: { bg: "#EDE9FE", color: "#7C3AED" },
  Bills: { bg: "#FEF3C7", color: "#D97706" },
  Utilities: { bg: "#FEF3C7", color: "#D97706" },
  Shopping: { bg: "#FCE7F3", color: "#EC4899" },
  Health: { bg: "#ECFDF5", color: "#10B981" },
  Education: { bg: "#EDE9FE", color: "#7C3AED" },
  Other: { bg: "#F3F4F6", color: "#6B7280" },
};

function getCategoryAccent(category?: unknown) {
  const normalized = getExpenseCategoryName(category).trim().toLowerCase();
  if (normalized.includes("travel")) return categoryAccents.Travel;
  if (normalized.includes("food")) return categoryAccents.Food;
  if (normalized.includes("fuel") || normalized.includes("fule")) {
    return categoryAccents.Fuel;
  }
  if (normalized.includes("bike") || normalized.includes("motorcycle")) {
    return categoryAccents.Bike;
  }
  if (normalized.includes("bill") || normalized.includes("utilit")) {
    return categoryAccents.Bills;
  }
  if (normalized.includes("shopping")) return categoryAccents.Shopping;
  const matchingCategory = Object.keys(categoryAccents).find(
    (name) => name.toLowerCase() === normalized,
  );
  return matchingCategory
    ? categoryAccents[matchingCategory]
    : categoryAccents.Other;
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

function getCategoryIcon(category?: unknown) {
  const normalized = getExpenseCategoryName(category).trim().toLowerCase();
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

function getExpenseCategoryName(category: unknown) {
  if (typeof category === "string" && category.trim()) return category.trim();
  if (!category || typeof category !== "object") return "Other";

  const value = category as Record<string, unknown>;
  for (const candidate of [
    value.name,
    value.category_name,
    value.categoryName,
    value.title,
  ]) {
    if (typeof candidate === "string" && candidate.trim()) {
      return candidate.trim();
    }
  }
  return "Other";
}

export function getExpenseDetailRecord(responseData: unknown, selectedId: string) {
  let candidate: unknown = responseData;
  const wrapperKeys = [
    "expense",
    "expenses",
    "data",
    "result",
    "record",
    "expenseDetails",
  ];

  for (let depth = 0; depth < 6; depth += 1) {
    if (Array.isArray(candidate)) {
      return candidate.find((item) => String(item?.id) === selectedId);
    }
    if (!candidate || typeof candidate !== "object") return null;

    const record = candidate as Record<string, unknown>;
    if (record.id !== undefined) {
      if (String(record.id) !== selectedId) {
        throw new Error("The server returned details for a different expense.");
      }
      return record;
    }

    const next = wrapperKeys
      .map((key) => record[key])
      .find(
        (value) =>
          value !== null &&
          typeof value === "object" &&
          (Array.isArray(value) || Object.keys(value).length > 0),
      );
    if (next === undefined) return record;
    candidate = next;
  }

  return null;
}

function getCurrentDate() {
  const now = new Date();
  // Use local date instead of UTC to avoid timezone-related date mismatches
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function getCurrentTime() {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, "0")}:${String(
    now.getMinutes(),
  ).padStart(2, "0")}`;
}

function parseExpenseTimestamp(value?: string | number) {
  if (typeof value === "number" && Number.isFinite(value)) {
    const timestamp = new Date(
      Math.abs(value) < 100_000_000_000 ? value * 1000 : value,
    );
    return Number.isNaN(timestamp.getTime()) ? null : timestamp;
  }

  if (typeof value !== "string" || !value.trim()) return null;

  const parsed = parseLocalDateTimeValue(value.trim());
  if (parsed) return parsed;

  if (/^\d{10,13}$/.test(value.trim())) {
    const numericValue = Number(value.trim());
    const timestamp = new Date(
      value.trim().length === 10 ? numericValue * 1000 : numericValue,
    );
    return Number.isNaN(timestamp.getTime()) ? null : timestamp;
  }

  return null;
}

function parseExpenseTime(value?: string | number) {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const match =
    /(?:^|[T ])(\d{1,2}):(\d{2})(?::\d{2}(?:\.\d+)?)?\s*(AM|PM)?\b/i.exec(
      String(value).trim(),
    );
  if (!match) return null;

  let hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (match[3]) {
    if (hours < 1 || hours > 12) return null;
    hours = (hours % 12) + (match[3].toUpperCase() === "PM" ? 12 : 0);
  }
  if (hours > 23 || minutes > 59) return null;

  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

function getExpenseDateTime(expense: ExpenseItem) {
  const rawDateValues = [expense.expense_date, expense.date].filter(
    (value) => value !== undefined && value !== null && String(value).trim(),
  );
  const parsedDateValue = rawDateValues
    .map((value) => ({ value, date: parseExpenseTimestamp(value) }))
    .find((candidate) => candidate.date);
  const rawDate = parsedDateValue?.value ?? rawDateValues[0];
  const parsedDate =
    parsedDateValue?.date ?? parseExpenseTimestamp(rawDate);
  const timeValues = [expense.expense_time, expense.time].filter(
    (value) => value !== undefined && value !== null && String(value).trim(),
  );
  const time =
    timeValues.map(parseExpenseTime).find(Boolean) ??
    (typeof rawDate === "string" &&
    /[T ]\d{1,2}:\d{2}/.test(rawDate) &&
    parsedDate
      ? formatLocalTime(parsedDate)
      : null);

  return {
    date: parsedDate ? formatLocalDate(parsedDate) : null,
    time,
  };
}

function formatAmount(value: number | string | undefined) {
  const numeric = Number(value || 0);
  return `₹${numeric.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatDate(dateString?: string) {
  if (!dateString) return "—";
  const date = parseLocalDate(dateString);
  if (!date) return dateString;
  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function getExpenseAttachments(expense: ExpenseItem): ExpenseAttachment[] {
  const candidates = [
    expense.attachment,
    expense.attachments,
    expense.files,
    expense.media,
    expense.images,
    expense.videos,
    expense.audio_files,
    expense.video,
    expense.video_url,
    expense.audio,
    expense.audio_url,
    expense.receipt,
    expense.image,
    expense.attachment_url,
    expense.receipt_url,
    expense.receipt_path,
    expense.receipt_image,
    expense.image_url,
    expense.image_path,
    expense.expense_image,
    expense.attachment_path,
  ];
  const attachments = candidates
    .flatMap((value) => (Array.isArray(value) ? value : [value]))
    .flatMap((candidate): ExpenseAttachment[] => {
      if (typeof candidate === "string") {
        const path = candidate.trim();
        return path
          ? [{
              uri: getAttachmentUrl(path),
              name: path.split(/[\\/]/).pop() || "Expense attachment",
            }]
          : [];
      }
      if (!candidate || typeof candidate !== "object") return [];

      const item = candidate as Record<string, unknown>;
      const path = [
        item.uri,
        item.url,
        item.file_url,
        item.path,
        item.file_path,
      ].find(
        (value): value is string =>
          typeof value === "string" && !!value.trim(),
      );
      if (!path) return [];

      const nameValue = item.name ?? item.file_name ?? item.filename;
      const mimeTypeValue = item.mime_type ?? item.mimeType ?? item.type;
      return [{
        uri: getAttachmentUrl(path),
        name:
          typeof nameValue === "string"
            ? nameValue
            : path.split(/[\\/]/).pop() || "Expense attachment",
        mimeType:
          typeof mimeTypeValue === "string" ? mimeTypeValue : undefined,
      }];
    });

  return attachments.filter(
    (attachment, index) =>
      attachments.findIndex((item) => item.uri === attachment.uri) === index,
  );
}

function getAttachmentUrl(path: string) {
  if (/^(https?:|file:|content:)/i.test(path)) return path;
  return `${API_BASE_URL.replace(/\/api\/?$/, "")}${path.startsWith("/") ? "" : "/"}${path}`;
}

function formatTimestamp(value?: string) {
  if (!value) return "";
  const localDateTime = parseLocalDateTimeValue(value);
  const date = localDateTime ?? new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return `${formatDate(formatLocalDate(date))} · ${date.toLocaleTimeString("en-IN", {
    hour: "numeric",
    minute: "2-digit",
  })}`;
}

function getExpenseMonth(dateString?: string) {
  if (!dateString) return { key: "unknown", label: "Date not set" };
  const isoDate = dateString.match(/^(\d{4})-(\d{2})/);
  const date = isoDate
    ? new Date(Number(isoDate[1]), Number(isoDate[2]) - 1, 1)
    : parseLocalDate(dateString);
  if (!date) return { key: "unknown", label: "Date not set" };
  const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
  return {
    key,
    label: date.toLocaleDateString("en-IN", {
      month: "long",
      year: "numeric",
    }),
  };
}

function getTransferRows(data: any): TransferItem[] {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.transfers)) return data.transfers;
  if (Array.isArray(data?.data)) return data.data;
  if (Array.isArray(data?.data?.transfers)) return data.data.transfers;
  return [];
}

function getIncomeRows(data: any): IncomeSource[] {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.incomes)) return data.incomes;
  if (Array.isArray(data?.data)) return data.data;
  if (Array.isArray(data?.data?.incomes)) return data.data.incomes;
  return [];
}

function getTransferPurposeOptions(
  data: any,
  transfers: TransferItem[],
): string[] {
  const rows = Array.isArray(data)
    ? data
    : Array.isArray(data?.categories)
      ? data.categories
      : Array.isArray(data?.data?.categories)
        ? data.data.categories
        : [];
  const purposes = rows.flatMap((item: unknown) => {
    if (!item || typeof item !== "object") return [];
    const category = item as Record<string, unknown>;
    const type = String(
      category.catType ?? category.type ?? category.category_type ?? "",
    ).toLowerCase();
    const name = String(category.name ?? category.category_name ?? "").trim();
    return type.includes("transfer") && name ? [name] : [];
  });
  const existingPurposes = transfers.flatMap((transfer) => {
    const purpose = String(transfer.purpose ?? transfer.category ?? "").trim();
    return purpose ? [purpose] : [];
  });
  return Array.from(new Set([...purposes, ...existingPurposes]));
}

function getExpenseCategoryOptions(data: any, activeOnly = false): string[] {
  const rows = Array.isArray(data)
    ? data
    : Array.isArray(data?.categories)
      ? data.categories
      : Array.isArray(data?.data)
        ? data.data
        : [];
  const hasCategoryRecords = rows.length > 0;

  const categories = rows
    .map((item: unknown): string => {
      if (typeof item === "string") return item.trim();
      if (!item || typeof item !== "object") return "";
      const category = item as Record<string, unknown>;
      const status = String(category.status ?? "Active").trim().toLowerCase();
      if (activeOnly && status !== "active") return "";
      const categoryType = String(
        category.catType ??
          category.category_type ??
          category.type ??
          "Expensive",
      )
        .trim()
        .toLowerCase();
      if (!categoryType.includes("expense") && !categoryType.includes("expensive")) {
        return "";
      }
      const nestedCategory = category.category;
      const name =
        category.name ??
        category.category_name ??
        (typeof nestedCategory === "string"
          ? nestedCategory
          : (nestedCategory as Record<string, unknown> | undefined)?.name) ??
        category.title;
      return typeof name === "string" ? name.trim() : "";
    })
    .filter((category: string) => category.length > 0);

  if (categories.length) return Array.from(new Set(categories));
  return activeOnly && hasCategoryRecords ? [] : fallbackCategories;
}

function getTransferBalance(transfer: TransferItem) {
  const remaining = Number(transfer.remaining_amount);
  if (Number.isFinite(remaining)) return remaining;
  return Math.max(
    0,
    Number(transfer.amount || 0) - Number(transfer.total_expense || 0),
  );
}

function isTravelCategory(category: string) {
  return category.trim().toLowerCase().includes("travel");
}

export default function Expenses() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const router = useRouter();
  const isStandaloneExpenseForm = usePathname() === "/expense-form";
  const { create: rawCreate, edit: rawEditId } = useLocalSearchParams<{
    create?: string | string[];
    edit?: string | string[];
  }>();
  const createParam = Array.isArray(rawCreate) ? rawCreate[0] : rawCreate;
  const editId = Array.isArray(rawEditId) ? rawEditId[0] : rawEditId;
  const [expenses, setExpenses] = useState<ExpenseItem[]>([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [transfers, setTransfers] = useState<TransferItem[]>([]);
  const [incomeSources, setIncomeSources] = useState<IncomeSource[]>([]);
  const [transferPurposes, setTransferPurposes] = useState<string[]>([]);
  const [fundingIncomeId, setFundingIncomeId] = useState("");
  const [fundingExtraAmount, setFundingExtraAmount] = useState("");
  const [fundingPurpose, setFundingPurpose] = useState("");
  const [fundingReason, setFundingReason] = useState("");
  const [fundingDate, setFundingDate] = useState(formatLocalDate(new Date()));
  const [fundingTransfer, setFundingTransfer] = useState(false);
  const [loading, setLoading] = useState(true);
  const [categoryOptions, setCategoryOptions] = useState<string[]>(fallbackCategories);
  const [activeCategoryOptions, setActiveCategoryOptions] =
    useState<string[]>(fallbackCategories);
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [dateRange, setDateRange] = useState<DateRangeSelection>(() =>
    createDateRangeSelection("All"),
  );
  const [amountMin, setAmountMin] = useState("");
  const [amountMax, setAmountMax] = useState("");
  const [sort, setSort] = useState<SortOption>(DEFAULT_FILTER_STATE.sort);
  const [viewMode, setViewMode] = useState<ViewModeOption>("table");
  const [search, setSearch] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [showSummaryCards, setShowSummaryCards] = useState(false);
  const [isModalVisible, setIsModalVisible] = useState(
    isStandaloneExpenseForm && createParam === "1",
  );
  const [editingExpenseId, setEditingExpenseId] = useState<number | string | null>(null);
  const [isFilterSheetVisible, setIsFilterSheetVisible] = useState(false);
  const [categoryFilterSearch, setCategoryFilterSearch] = useState("");
  const [formErrors, setFormErrors] = useState({
    category: "",
    payment_method: "",
    transfer_amount: "",
  });
  const [saving, setSaving] = useState(false);
  const [pendingDeleteExpense, setPendingDeleteExpense] =
    useState<ExpenseItem | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [closeFormAfterSuccess, setCloseFormAfterSuccess] = useState(false);
  const [manualTransfer, setManualTransfer] = useState(false);
  const [customTransferAmount, setCustomTransferAmount] = useState(false);
  const [attachment, setAttachment] = useState<PickedAttachment | null>(null);
  const [form, setForm] = useState<ExpenseForm>({
    title: "",
    expense_amount: "",
    transfer_id: "",
    transfer_amount: "",
    category: "",
    from: "",
    to: "",
    payment_method: "Cash",
    date: getCurrentDate(),
    time: getCurrentTime(),
    notes: "",
    location: "",
  });
  const expenseFormCategoryOptions =
    editingExpenseId !== null &&
    form.category &&
    !activeCategoryOptions.includes(form.category)
      ? [...activeCategoryOptions, form.category]
      : activeCategoryOptions;
  const selectedFundingIncome = incomeSources.find(
    (income) => String(income.id) === fundingIncomeId,
  );
  const fundingAvailableBalance = selectedFundingIncome
    ? Number(
        selectedFundingIncome.remaining_amount ?? selectedFundingIncome.amount ?? 0,
      )
    : 0;

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            showSummaryCards ? "Hide expense summaries" : "Show expense summaries"
          }
          accessibilityState={{ selected: showSummaryCards }}
          onPress={() => {
            LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
            setShowSummaryCards((visible) => !visible);
          }}
          style={{
            width: 44,
            height: 44,
            alignItems: "center",
            justifyContent: "center",
            borderRadius: 22,
            marginRight: 12,
            backgroundColor: showSummaryCards
              ? "rgba(255,255,255,0.28)"
              : "rgba(255,255,255,0.15)",
          }}
        >
          <Ionicons
            name={showSummaryCards ? "funnel" : "funnel-outline"}
            size={22}
            color={showSummaryCards ? Colors.accent : Colors.white}
          />
        </Pressable>
      ),
    });
  }, [navigation, showSummaryCards]);

  const filterValues = useMemo<FilterState>(
    () => ({
      ...DEFAULT_FILTER_STATE,
      dateRange,
      category: selectedCategory === "All" ? "" : selectedCategory,
      amountMin,
      amountMax,
      sort,
      viewMode,
    }),
    [dateRange, selectedCategory, amountMin, amountMax, sort, viewMode],
  );

  const transferAmountOptions = useMemo(
    () => [
      { label: "No transfer", value: "", description: "" },
      ...transfers
        .filter((transfer) => getTransferBalance(transfer) > 0)
        .map((transfer) => {
          const amount = getTransferBalance(transfer);
          return {
            label: `${transfer.title || "Transfer"} • ${formatAmount(amount)}`,
            value: String(transfer.id),
            description: `Available: ${formatAmount(amount)}`,
          };
        }),
    ],
    [transfers],
  );

  const applyExpenseFilters = (filters: FilterState) => {
    setCurrentPage(1);
    setDateRange(filters.dateRange);
    setSelectedCategory(filters.category || "All");
    setAmountMin(filters.amountMin);
    setAmountMax(filters.amountMax);
    setSort(filters.sort);
    setViewMode(filters.viewMode);
  };

  const showAllExpenses = () => {
    setCurrentPage(1);
    setSearch("");
    applyExpenseFilters(DEFAULT_FILTER_STATE);
  };

  const handleExpenseSearchChange = (value: string) => {
    setCurrentPage(1);
    setSearch(value);
  };

  const openAddExpense = () => {
    resetForm();
    setFormErrors({ category: "", payment_method: "", transfer_amount: "" });
    setIsModalVisible(true);
  };

  const handleUnauthorized = useCallback(async () => {
    await logoutUser();
    router.replace("/auth/login");
  }, [router]);

  const fetchFormOptions = useCallback(async () => {
    try {
      const categoriesRequest = getShared("/categories")
        .then((response: { data?: any }) => {
          setCategoryOptions(getExpenseCategoryOptions(response?.data));
          setActiveCategoryOptions(
            getExpenseCategoryOptions(response?.data, true),
          );
        });
      const transfersRequest = getShared("/transfers")
        .then((response: { data?: any }) =>
          setTransfers(getTransferRows(response?.data)),
        )
        .catch(() => undefined);
      await Promise.all([categoriesRequest, transfersRequest]);
    } catch (error) {
      const status = (error as any)?.status || (error as any)?.response?.status;
      if (status === 401) {
        await handleUnauthorized();
        return;
      }
      console.error("Failed to load expense form options:", error);
      Alert.alert(
        "Error",
        getApiErrorMessage(error, "Failed to load expense options."),
      );
    } finally {
      setLoading(false);
    }
  }, [handleUnauthorized]);

  const fetchTransferFundingOptions = async () => {
    try {
      const [incomesResponse, categoriesResponse, transfersResponse] =
        await Promise.all([
        getShared("/incomes"),
        getShared("/categories"),
        getShared("/transfers"),
      ]);
      const availableTransfers = getTransferRows(transfersResponse?.data);
      setIncomeSources(getIncomeRows(incomesResponse?.data));
      setTransfers(availableTransfers);
      setTransferPurposes(
        getTransferPurposeOptions(categoriesResponse?.data, availableTransfers),
      );
      return true;
    } catch (error) {
      const status = (error as any)?.status || (error as any)?.response?.status;
      if (status === 401) {
        await handleUnauthorized();
        return false;
      }
      Alert.alert(
        "Unable to load funding options",
        getApiErrorMessage(error, "Please try again."),
      );
      return false;
    }
  };

  const fetchAll = useCallback(async (showRefreshIndicator = false) => {
    try {
      if (showRefreshIndicator) setRefreshing(true);
      const getExpenseData = (url: string) =>
        getShared(url, { forceRefresh: showRefreshIndicator });
      const [expensesRes, categoriesRes, transfersRes] =
        await Promise.all([
          getExpenseData("/expenses"),
          getExpenseData("/categories"),
          getExpenseData("/transfers").catch(() => null),
        ]);

      setExpenses(Array.isArray(expensesRes?.data) ? expensesRes.data : []);
      setTransfers(getTransferRows(transfersRes?.data));
      setCategoryOptions(getExpenseCategoryOptions(categoriesRes?.data));
      setActiveCategoryOptions(
        getExpenseCategoryOptions(categoriesRes?.data, true),
      );
    } catch (error) {
      const status = (error as any)?.status || (error as any)?.response?.status;
      if (status === 401) {
        await handleUnauthorized();
        return;
      }
      console.error(error);
      Alert.alert(
        "Error",
        getApiErrorMessage(error, "Failed to load expenses."),
      );
      setExpenses([]);
      setCategoryOptions(fallbackCategories);
      setActiveCategoryOptions(fallbackCategories);
    } finally {
      setRefreshing(false);
      setLoading(false);
    }
  }, [handleUnauthorized]);

  useFocusEffect(
    useCallback(() => {
      if (isStandaloneExpenseForm && !editId) {
        void fetchFormOptions();
      } else {
        void fetchAll();
      }
    }, [editId, fetchAll, fetchFormOptions, isStandaloneExpenseForm]),
  );

  const visibleExpenses = useMemo(() => {
    const query = search.trim().toLowerCase();
    const filtered = expenses.filter((expense) => {
      const matchesCategory =
        selectedCategory === "All" ||
        (expense.category || "Other") === selectedCategory;
      const matchesDate = isDateInRange(
        getExpenseDateTime(expense).date,
        dateRange,
      );
      const amount = Number(expense.expense_amount ?? expense.amount ?? 0);
      const matchesMin = amountMin === "" || amount >= Number(amountMin);
      const matchesMax = amountMax === "" || amount <= Number(amountMax);
      const haystack = `${expense.title || ""} ${expense.category || ""} ${
        expense.notes || ""
      }`.toLowerCase();
      const matchesSearch = !query || haystack.includes(query);
      return (
        matchesCategory &&
        matchesSearch &&
        matchesDate &&
        matchesMin &&
        matchesMax
      );
    });
    return filtered.sort((left, right) => {
      const leftAmount = Number(left.expense_amount ?? left.amount ?? 0);
      const rightAmount = Number(right.expense_amount ?? right.amount ?? 0);
      const leftDate =
        parseLocalDate(getExpenseDateTime(left).date || undefined)?.getTime() ||
        0;
      const rightDate =
        parseLocalDate(getExpenseDateTime(right).date || undefined)?.getTime() ||
        0;
      if (sort === "Oldest First") return leftDate - rightDate;
      if (sort === "Amount: High to Low") return rightAmount - leftAmount;
      if (sort === "Amount: Low to High") return leftAmount - rightAmount;
      return rightDate - leftDate;
    });
  }, [
    expenses,
    search,
    selectedCategory,
    dateRange,
    amountMin,
    amountMax,
    sort,
  ]);

  const totalPages = Math.ceil(visibleExpenses.length / expensesPerPage);
  const displayedPage = Math.min(currentPage, Math.max(totalPages, 1));
  const paginatedExpenses = visibleExpenses.slice(
    (displayedPage - 1) * expensesPerPage,
    displayedPage * expensesPerPage,
  );

  const expensesByMonth = useMemo(() => {
    const groups = new Map<
      string,
      { label: string; expenses: ExpenseItem[] }
    >();
    for (const expense of paginatedExpenses) {
      const month = getExpenseMonth(
        getExpenseDateTime(expense).date || undefined,
      );
      const group = groups.get(month.key) || { label: month.label, expenses: [] };
      group.expenses.push(expense);
      groups.set(month.key, group);
    }
    return Array.from(groups.entries())
      .sort(([left], [right]) => {
        if (left === "unknown") return 1;
        if (right === "unknown") return -1;
        return right.localeCompare(left);
      })
      .map(([key, group]) => ({ key, ...group }));
  }, [paginatedExpenses]);

  const filteredExpenseTotal = useMemo(
    () =>
      visibleExpenses.reduce(
        (sum, expense) =>
          sum + Number(expense.expense_amount ?? expense.amount ?? 0),
        0,
      ),
    [visibleExpenses],
  );

  const totals = useMemo(
    () => ({
      totalExpense: expenses.reduce(
        (sum, item) => sum + Number(item.expense_amount ?? item.amount ?? 0),
        0,
      ),
      todayExpense: expenses
        .filter((item) => {
          const dateValue = getExpenseDateTime(item).date;
          if (!dateValue) return false;
          const date = parseLocalDate(dateValue);
          const now = new Date();
          return (
            !!date &&
            date.getFullYear() === now.getFullYear() &&
            date.getMonth() === now.getMonth() &&
            date.getDate() === now.getDate()
          );
        })
        .reduce(
          (sum, item) => sum + Number(item.expense_amount ?? item.amount ?? 0),
          0,
        ),
    }),
    [expenses],
  );

  const resetForm = () => {
    setEditingExpenseId(null);
    setForm({
      title: "",
      expense_amount: "",
      transfer_id: "",
      transfer_amount: "",
      category: activeCategoryOptions[0] || "",
      from: "",
      to: "",
      payment_method: "Cash",
      date: getCurrentDate(),
      time: getCurrentTime(),
      notes: "",
      location: "",
    });
    setManualTransfer(false);
    setCustomTransferAmount(false);
    setAttachment(null);
    setFundingIncomeId("");
    setFundingExtraAmount("");
    setFundingPurpose("");
    setFundingReason("");
    setFundingDate(formatLocalDate(new Date()));
  };

  const applyTransferSelection = (transferId: string, useFullBalance = true) => {
    const selectedTransfer = transfers.find(
      (transfer) => String(transfer.id) === String(transferId),
    );
    if (!selectedTransfer) {
      setForm((current) => ({
        ...current,
        transfer_id: transferId,
        transfer_amount: useFullBalance ? "" : current.transfer_amount,
      }));
      return;
    }

    setCustomTransferAmount(false);
    setForm((current) => ({
      ...current,
      transfer_id: String(selectedTransfer.id),
      transfer_amount: useFullBalance
        ? String(getTransferBalance(selectedTransfer))
        : current.transfer_amount,
    }));
  };

  const submitTransferFunding = async () => {
    const selectedTransfer = transfers.find(
      (transfer) => String(transfer.id) === form.transfer_id,
    );
    const amount = Number(fundingExtraAmount);

    if (!selectedTransfer) {
      Alert.alert("Transfer required", "Select a transfer to fund.");
      return;
    }
    if (!fundingIncomeId) {
      Alert.alert("Income source required", "Select an income source.");
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      Alert.alert("Invalid amount", "Enter an extra amount greater than zero.");
      return;
    }
    if (!Number.isFinite(fundingAvailableBalance) || amount > fundingAvailableBalance) {
      Alert.alert(
        "Insufficient income balance",
        `Available: ${formatAmount(fundingAvailableBalance)}`,
      );
      return;
    }
    if (!fundingPurpose.trim()) {
      Alert.alert("Purpose required", "Select a transfer purpose.");
      return;
    }
    if (!fundingReason.trim()) {
      Alert.alert("Reason required", "Enter a reason for this transfer.");
      return;
    }
    if (!parseLocalDate(fundingDate)) {
      Alert.alert("Invalid transfer date", "Select a valid transfer date.");
      return;
    }

    setFundingTransfer(true);
    try {
      const response = await api.post(
        `/transfers/${selectedTransfer.id}/fund-from-income`,
        {
          incomeId: Number(fundingIncomeId),
          amount,
          purpose: fundingPurpose.trim(),
          reason: fundingReason.trim(),
          date: fundingDate,
        },
      );
      const result = response?.data?.data ?? response?.data ?? {};
      const updatedTransfer = result.transfer as TransferItem | undefined;
      if (updatedTransfer) {
        setTransfers((current) =>
          current.map((transfer) =>
            String(transfer.id) === String(updatedTransfer.id)
              ? { ...transfer, ...updatedTransfer }
              : transfer,
          ),
        );
      }
      if (result.income_remaining_amount !== undefined) {
        setIncomeSources((current) =>
          current.map((income) =>
            String(income.id) === fundingIncomeId
              ? { ...income, remaining_amount: result.income_remaining_amount }
              : income,
          ),
        );
      }
      setFundingExtraAmount("");
      setFundingReason("");

      let refreshFailed = false;
      try {
        const [transfersResponse, incomesResponse] = await Promise.all([
          getShared("/transfers"),
          getShared("/incomes"),
        ]);
        const refreshedTransfers = getTransferRows(transfersResponse?.data);
        setTransfers(refreshedTransfers);
        const refreshedSelectedTransfer = refreshedTransfers.find(
          (transfer) => String(transfer.id) === form.transfer_id,
        );
        if (refreshedSelectedTransfer) {
          setForm((current) => ({
            ...current,
            transfer_amount: String(getTransferBalance(refreshedSelectedTransfer)),
          }));
        }
        setIncomeSources(getIncomeRows(incomesResponse?.data));
      } catch (refreshError) {
        const status =
          (refreshError as any)?.status ||
          (refreshError as any)?.response?.status;
        if (status === 401) {
          await handleUnauthorized();
          return;
        }
        refreshFailed = true;
      }
      Alert.alert(
        "Transfer funded",
        refreshFailed
          ? `${result.message || "Transfer amount updated successfully."} Refresh the screen to update balances.`
          : result.message || "Transfer amount updated successfully.",
      );
    } catch (error) {
      const status = (error as any)?.status || (error as any)?.response?.status;
      if (status === 401) {
        await handleUnauthorized();
        return;
      }
      Alert.alert(
        "Unable to fund transfer",
        getApiErrorMessage(error, "Transfer funding failed."),
      );
    } finally {
      setFundingTransfer(false);
    }
  };

  const pickAttachment = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ["image/*", "application/pdf"],
        multiple: false,
        copyToCacheDirectory: true,
      });
      if (result.canceled) return;
      const file = result.assets[0];
      if ((file.size || 0) > 10 * 1024 * 1024) {
        Alert.alert("Receipt too large", "Choose a file smaller than 10 MB.");
        return;
      }
      setAttachment({
        uri: file.uri,
        name: file.name,
        mimeType: file.mimeType || "application/octet-stream",
        size: file.size,
      });
    } catch (error) {
      Alert.alert("Unable to select receipt", getApiErrorMessage(error));
    }
  };

  const openAttachmentPreview = async (uri: string) => {
    try {
      await Linking.openURL(uri);
    } catch {
      Alert.alert("Unable to open receipt", "No app could open this file.");
    }
  };

  const handleCreateExpense = async () => {
    const nextErrors = {
      category: !form.category.trim() ? "Please select a category." : "",
      payment_method: !form.payment_method.trim()
        ? "Please select a payment type."
        : "",
      transfer_amount: "",
    };

    setFormErrors(nextErrors);

    if (!form.title.trim() || !form.expense_amount || !form.category.trim() || !form.date.trim()) {
      Alert.alert(
        "Error",
        "Title, expense amount, category, and date are required.",
      );
      return;
    }

    if (!form.payment_method.trim()) {
      Alert.alert("Payment Type required", "Please select a payment type.");
      return;
    }

    const selectedTime = parseExpenseTime(form.time);
    if (!parseLocalDate(form.date) || !selectedTime) {
      Alert.alert("Invalid date or time", "Select a valid expense date and time.");
      return;
    }

    const isTravel = isTravelCategory(form.category);
    if (isTravel && (!form.from.trim() || !form.to.trim())) {
      Alert.alert(
        "Travel details required",
        "Enter both a starting point and destination.",
      );
      return;
    }

    if (form.transfer_id) {
      const selectedTransfer = transfers.find(
        (transfer) => String(transfer.id) === form.transfer_id,
      );
      const originalExpense = expenses.find(
        (expense) => String(expense.id) === String(editingExpenseId),
      );
      const balanceAlreadyUsedByExpense =
        originalExpense &&
        String(originalExpense.transfer_id) === form.transfer_id
          ? Number(originalExpense.expense_amount ?? originalExpense.amount ?? 0)
          : 0;
      const transferBalance = selectedTransfer
        ? getTransferBalance(selectedTransfer) + balanceAlreadyUsedByExpense
        : 0;
      const selectedAmount = Number(form.transfer_amount);
      if (!selectedTransfer || !Number.isFinite(selectedAmount) || selectedAmount <= 0) {
        nextErrors.transfer_amount = "Select a valid available transfer amount.";
        setFormErrors(nextErrors);
        Alert.alert("Transfer amount required", "Select a valid available transfer amount.");
        return;
      }
      if (selectedAmount > transferBalance) {
        nextErrors.transfer_amount = `Choose an amount up to ${formatAmount(transferBalance)}.`;
        setFormErrors(nextErrors);
        Alert.alert(
          "Transfer amount too high",
          `Choose an amount up to ${formatAmount(transferBalance)}.`,
        );
        return;
      }
    }

    try {
      setSaving(true);
      const isEditing = editingExpenseId !== null;

      const payload = new FormData();
      
      // Mirror Web logic for appending fields
      const formEntries = {
        title: form.title.trim(),
        expense_amount: form.expense_amount,
        category: form.category.trim(),
        payment_method: form.payment_method,
        date: form.date.trim(),
        time: selectedTime,
        notes: form.notes || "",
        location: form.location.trim(),
        transfer_id: form.transfer_id || "",
        transfer_amount: form.transfer_amount || "",
      };

      Object.entries(formEntries).forEach(([k, v]) => {
        if (v !== null && v !== undefined && v !== "") {
          payload.append(k, String(v));
        }
      });

      // Handle from/to based on travel category like Web
      if (isTravel) {
        if (form.from.trim()) payload.append("from", form.from.trim());
        if (form.to.trim()) payload.append("to", form.to.trim());
      } else {
        payload.append("from", "");
        payload.append("to", "");
      }

      if (attachment) {
        payload.append("attachment", {
          uri: attachment.uri,
          name: attachment.name,
          type: attachment.mimeType,
        } as any);
      }

      const requestConfig = {
        headers: { "Content-Type": "multipart/form-data" },
      };
      const response = isEditing
        ? await api.put(`/expenses/${editingExpenseId}`, payload, requestConfig)
        : await api.post("/expenses", payload, requestConfig);

      const savedExpense = response?.data?.expense || response?.data || null;
      if (isEditing) {
        setExpenses((current) =>
          current.map((item) =>
            String(item.id) === String(editingExpenseId)
              ? {
                  ...item,
                  ...(savedExpense || {}),
                  expense_date: form.date.trim(),
                  date: form.date.trim(),
                  expense_time: selectedTime,
                  time: selectedTime,
                }
              : item,
          ),
        );
      } else {
        setExpenses((current) =>
          savedExpense ? [savedExpense, ...current] : current,
        );
      }
      if (isStandaloneExpenseForm && !editId) {
        void fetchFormOptions();
      } else {
        void fetchAll();
      }
      setCloseFormAfterSuccess(true);
      setSuccessMessage(
        isEditing
          ? "Expense updated successfully."
          : "Expense saved successfully.",
      );
    } catch (error) {
      const status = (error as any)?.status || (error as any)?.response?.status;
      if (status === 401) {
        await handleUnauthorized();
        return;
      }
      Alert.alert(
        "Error",
        getApiErrorMessage(error, "Failed to save expense."),
      );
    } finally {
      setSaving(false);
    }
  };

  const handleEditExpense = (expense: ExpenseItem) => {
    const expenseCategory =
      expense.category ?? expense.category_name ?? expense.expense_category;
    const { date: savedDate, time: savedTime } = getExpenseDateTime(expense);

    setForm({
      title: expense.title || "",
      expense_amount: String(expense.expense_amount ?? expense.amount ?? ""),
      transfer_id: String(expense.transfer_id ?? ""),
      transfer_amount: String(expense.transfer_amount ?? ""),
      category: expenseCategory
        ? getExpenseCategoryName(expenseCategory)
        : activeCategoryOptions[0] || "",
      from: expense.from || "",
      to: expense.to || "",
      payment_method: expense.payment_method || "Cash",
      date: savedDate || getCurrentDate(),
      time: savedTime || getCurrentTime(),
      notes: expense.notes || "",
      location: expense.location || "",
    });
    setFormErrors({ category: "", payment_method: "", transfer_amount: "" });
    setEditingExpenseId(expense.id);
    setAttachment(null);
    setFundingIncomeId("");
    setFundingExtraAmount("");
    setFundingPurpose("");
    setFundingReason("");
    setFundingDate(formatLocalDate(new Date()));
    if (expense.transfer_id) void fetchTransferFundingOptions();
    setIsModalVisible(true);
  };

  const closeExpenseForm = () => {
    resetForm();
    if (!isStandaloneExpenseForm) {
      setIsModalVisible(false);
      return;
    }

    if (router.canGoBack()) router.back();
    else router.replace("/tabs/expenses");
  };

  const openRequestedExpense = useEffectEvent(() => {
    if (createParam === "1") {
      openAddExpense();
      router.setParams({ create: undefined });
      return;
    }
    if (!editId || loading) return;
    const expense = expenses.find((item) => String(item.id) === editId);
    if (!expense) {
      Alert.alert("Expense not found", "This expense is no longer available.");
      if (router.canGoBack()) router.back();
      return;
    }
    handleEditExpense(expense);
    router.setParams({ edit: undefined });
  });

  useEffect(() => {
    if (createParam !== "1" && (!editId || loading)) return;
    const timeout = setTimeout(() => openRequestedExpense(), 0);
    return () => clearTimeout(timeout);
  }, [createParam, editId, expenses.length, loading]);

  const handleDeleteExpense = (expense: ExpenseItem) => {
    setPendingDeleteExpense(expense);
  };

  const confirmDeleteExpense = async () => {
    if (!pendingDeleteExpense) return;
    const expense = pendingDeleteExpense;
    setPendingDeleteExpense(null);
    try {
      await api.delete(`/expenses/${expense.id}`);
      setExpenses((current) =>
        current.filter((item) => String(item.id) !== String(expense.id)),
      );
      setSuccessMessage("Expense removed.");
    } catch (error) {
      const status =
        (error as any)?.status || (error as any)?.response?.status;
      if (status === 401) {
        await handleUnauthorized();
        return;
      }
      Alert.alert(
        "Error",
        getApiErrorMessage(error, "Failed to delete expense."),
      );
    }
  };

  return (
    <SafeAreaView
      edges={isStandaloneExpenseForm ? [] : ["bottom"]}
      style={{ flex: 1, backgroundColor: "#F2F5EA" }}
    >
      <ConfirmPopup
        visible={pendingDeleteExpense !== null}
        type="delete"
        message={
          pendingDeleteExpense
            ? `Delete "${pendingDeleteExpense.title}"?`
            : undefined
        }
        onConfirm={confirmDeleteExpense}
        onCancel={() => setPendingDeleteExpense(null)}
      />
      <ConfirmPopup
        visible={successMessage !== null}
        type="success"
        message={successMessage ?? ""}
        onConfirm={() => {
          setSuccessMessage(null);
          if (closeFormAfterSuccess) {
            setCloseFormAfterSuccess(false);
            closeExpenseForm();
          }
        }}
      />
      <View style={{ flex: 1, backgroundColor: "#F2F5EA" }}>
        {/* ── Hero Header ── */}
        <View
          style={{
            paddingTop: showSummaryCards ? 8 : 0,
            paddingBottom: 16,
            paddingHorizontal: 16,
          }}
        >
          {showSummaryCards && (
            <View
              style={{
                flexDirection: "row",
                flexWrap: "wrap",
                gap: 12,
              }}
            >
              <HeroStatCard
                title="Total Amount"
                subtitle="All time expenses"
                value={formatAmount(filteredExpenseTotal)}
                icon="wallet-outline"
                iconBg="#8EB379"
                iconColor="#FFFFFF"
                trendPercent="8%"
                trendText="more than last month"
              />
              <HeroStatCard
                title="Today Amount"
                subtitle="Your expenses today"
                value={formatAmount(totals.todayExpense)}
                icon="calendar-outline"
                iconBg="#DDF2D1"
                iconColor="#7E9E67"
                trendPercent="12%"
                trendText="more than yesterday"
              />
            </View>
          )}
        </View>

        {loading ? (
          <View
            style={{
              flex: 1,
              alignItems: "center",
              justifyContent: "center",
              paddingHorizontal: 16,
              paddingBottom: insets.bottom + 80,
            }}
          >
            <View
              style={{
                
                
                alignItems: "center",
                justifyContent: "center",
                
               
                
                
              }}
            >
              <ActivityIndicator size="large" color={Colors.primary} />
              <Text style={{ marginTop: 12, fontSize: 14, color: "#7B8580" }}>
                Loading expenses...
              </Text>
            </View>
          </View>
        ) : (
          <ScrollView
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => void fetchAll(true)}
                colors={[Colors.primary]}
                tintColor={Colors.primary}
              />
            }
            contentContainerStyle={{
              paddingHorizontal: 16,
              paddingTop: 0,
              paddingBottom: insets.bottom + 100,
            }}
          >
          {/* ── Search bar + Filter button ── */}
          <SearchBar
            className="mt-0"
            value={search}
            onChangeText={handleExpenseSearchChange}
            placeholder="Search expenses…"
            filterSheet={{
              currentFilters: filterValues,
              onApply: applyExpenseFilters,
              categories: categoryOptions,
              sections: ["date", "category", "amount", "sort", "viewMode"],
              initialExpandedSections: ["viewMode"],
            }}
            style={{ marginBottom: selectedCategory === "All" ? 20 : 0 }}
          />

          {/* Active filter chip */}
          {selectedCategory !== "All" && (
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                marginBottom: 20,
              }}
            >
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  backgroundColor: "#E8F5E9",
                  borderRadius: 20,
                  paddingHorizontal: 12,
                  paddingVertical: 6,
                  borderWidth: 1,
                  borderColor: "#B7DFC5",
                  gap: 6,
                }}
              >
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: "700",
                    color: "#1B4332",
                  }}
                >
                  {selectedCategory}
                </Text>
                <Pressable
                  onPress={() => {
                    setCurrentPage(1);
                    setSelectedCategory("All");
                  }}
                  hitSlop={8}
                >
                  <Ionicons name="close-circle" size={16} color="#2D6A4F" />
                </Pressable>
              </View>
              <Text style={{ marginLeft: 10, fontSize: 12, color: "#94A3B8" }}>
                {visibleExpenses.length} result
                {visibleExpenses.length !== 1 ? "s" : ""}
              </Text>
            </View>
          )}

          {/* ── Expense list ── */}
          {visibleExpenses.length === 0 ? (
            <View
              style={{
                backgroundColor: "#FFFFFF",
                borderRadius: 20,
                padding: 40,
                alignItems: "center",
                shadowColor: "#000",
                shadowOffset: { width: 0, height: 2 },
                shadowOpacity: 0.05,
                shadowRadius: 8,
                elevation: 2,
              }}
            >
              <View
                style={{
                  width: 72,
                  height: 72,
                  borderRadius: 36,
                  backgroundColor: "#F1F5F9",
                  justifyContent: "center",
                  alignItems: "center",
                  marginBottom: 14,
                }}
              >
                <Ionicons name="receipt-outline" size={34} color="#94A3B8" />
              </View>
              <Text
                style={{
                  fontSize: 18,
                  fontWeight: "800",
                  color: "#1E293B",
                  marginBottom: 6,
                }}
              >
                No expenses found
              </Text>
              <Text
                style={{ fontSize: 13, color: "#94A3B8", textAlign: "center" }}
              >
                Try a different category or{"\n"}use the New Expense button below.
              </Text>
            </View>
          ) : (
            <View>
              {expensesByMonth.map((month) => (
                <View key={month.key}>
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 10,
                      marginBottom: 12,
                      paddingHorizontal: 2,
                    }}
                  >
                    <View
                      style={{
                        flex: 1,
                        height: 1,
                        backgroundColor: "#D8E5D8",
                      }}
                    />
                    <View
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 7,
                        paddingHorizontal: 12,
                        paddingVertical: 5,
                        borderRadius: 20,
                        backgroundColor: "#E9F4E8",
                        borderWidth: 1,
                        borderColor: "#C5DEC3",
                      }}
                    >
                      <Ionicons
                        name="calendar-outline"
                        size={13}
                        color={Colors.forest}
                      />
                      <Text
                        style={{
                          color: Colors.forest,
                          fontSize: 12,
                          fontWeight: "700",
                          letterSpacing: 0.3,
                        }}
                      >
                        {month.label}
                      </Text>
                      <View
                        style={{
                          paddingHorizontal: 6,
                          paddingVertical: 1,
                          borderRadius: 10,
                          backgroundColor: Colors.forest,
                        }}
                      >
                        <Text
                          style={{
                            color: Colors.white,
                            fontSize: 10,
                            fontWeight: "700",
                          }}
                        >
                          {month.expenses.length}
                        </Text>
                      </View>
                    </View>
                    <View
                      style={{
                        flex: 1,
                        height: 1,
                        backgroundColor: "#D8E5D8",
                      }}
                    />
                  </View>
                  <View
                    style={
                      viewMode === "card"
                        ? {
                            flexDirection: "row",
                            flexWrap: "wrap",
                            justifyContent: "space-between",
                          }
                        : undefined
                    }
                  >
              {month.expenses.map((expense, index) => {
                const expenseCategory =
                  expense.category ??
                  expense.category_name ??
                  expense.expense_category;
                const { date: expenseDate, time: expenseTime } =
                  getExpenseDateTime(expense);
                const accent = getCategoryAccent(expenseCategory);
                const categoryIcon = getCategoryIcon(expenseCategory);

                return (
                  <View
                    key={String(expense.id)}
                    style={{
                      width: viewMode === "card" ? "48.5%" : "100%",
                      minHeight: viewMode === "card" ? 260 : undefined,
                      minWidth: 0,
                      position: viewMode === "card" ? "relative" : undefined,
                      backgroundColor: "#FFFFFF",
                      borderRadius: 16,
                      padding: viewMode === "card" ? 12 : 16,
                      paddingBottom: viewMode === "card" ? 58 : 16,
                      marginBottom: 12,
                      flexDirection: viewMode === "card" ? "column" : "row",
                      alignItems: viewMode === "card" ? "stretch" : "center",
                      borderWidth: 1,
                      borderColor: "#E4E8E3",
                      shadowColor: "#000",
                      shadowOffset: { width: 0, height: 2 },
                      shadowOpacity: viewMode === "card" ? 0 : 0.04,
                      shadowRadius: viewMode === "card" ? 0 : 6,
                      elevation: viewMode === "card" ? 0 : 2,
                    }}
                  >
                    <View
                      style={{
                        width: 36,
                        height: 36,
                        borderRadius: 12,
                        backgroundColor: accent.bg,
                        alignItems: "center",
                        justifyContent: "center",
                        alignSelf:
                          viewMode === "card" ? "flex-start" : undefined,
                        marginRight: viewMode === "card" ? 0 : 12,
                        marginBottom: viewMode === "card" ? 10 : 0,
                      }}
                    >
                      <Ionicons
                        name={categoryIcon}
                        size={19}
                        color={accent.color}
                      />
                    </View>

                    {/* Info */}
                    <View
                      style={{
                        flex: 1,
                        minWidth: 0,
                        marginLeft: 0,
                        marginTop: 0,
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 14,
                          fontWeight: "800",
                          color: "#293930",
                        }}
                        numberOfLines={viewMode === "card" ? 2 : 1}
                      >
                        {expense.title || "Expense"}
                      </Text>
                      <View
                        style={{
                          flexDirection: "row",
                          flexWrap: "wrap",
                          alignItems: "center",
                          marginTop: 4,
                          gap: 4,
                        }}
                      >
                        <View
                          style={{
                            backgroundColor:
                              viewMode === "card" ? "transparent" : accent.bg,
                            borderRadius: 6,
                            maxWidth: "100%",
                            paddingHorizontal: viewMode === "card" ? 0 : 7,
                            paddingVertical: viewMode === "card" ? 0 : 2,
                          }}
                        >
                          <Text
                            style={{
                              fontSize: 12,
                              fontWeight: "700",
                              color:
                                viewMode === "card" ? "#818D84" : accent.color,
                            }}
                            numberOfLines={1}
                          >
                            {getExpenseCategoryName(expenseCategory)}
                          </Text>
                        </View>
                        <Text
                          style={{
                            fontSize: 11,
                            color: "#7C8880",
                            flexShrink: 1,
                          }}
                          numberOfLines={1}
                        >
                          {formatDate(expenseDate || undefined)}
                          {expenseTime ? ` · ${expenseTime}` : ""}
                        </Text>
                      </View>
                      {expense.location ? (
                        <View
                          style={{
                            flexDirection: "row",
                            alignItems: "center",
                            marginTop: 6,
                            gap: 5,
                          }}
                        >
                          <Ionicons
                            name="location-outline"
                            size={12}
                            color="#64748B"
                          />
                          <Text
                            style={{ fontSize: 11, color: "#64748B", flex: 1 }}
                            numberOfLines={1}
                          >
                            {expense.location}
                          </Text>
                        </View>
                      ) : null}
                      {expense.from?.trim() || expense.to?.trim() ? (
                        <View
                          style={{
                            flexDirection: "row",
                            alignItems: "flex-start",
                            marginTop: 6,
                            gap: 5,
                          }}
                        >
                          <Ionicons
                            name="navigate-outline"
                            size={12}
                            color="#64748B"
                            style={{ marginTop: 2 }}
                          />
                          <View style={{ flex: 1, gap: 2 }}>
                            {expense.from?.trim() ? (
                              <Text
                                style={{ fontSize: 11, color: "#64748B" }}
                                numberOfLines={viewMode === "card" ? 2 : 1}
                              >
                                From: {expense.from.trim()}
                              </Text>
                            ) : null}
                            {expense.to?.trim() ? (
                              <Text
                                style={{ fontSize: 11, color: "#64748B" }}
                                numberOfLines={viewMode === "card" ? 2 : 1}
                              >
                                To: {expense.to.trim()}
                              </Text>
                            ) : null}
                          </View>
                        </View>
                      ) : null}
                    </View>

                    {viewMode === "card" ? (
                      <Text
                        style={{
                          position: "absolute",
                          top: 16,
                          right: 12,
                          maxWidth: "58%",
                          fontSize: 14,
                          fontWeight: "800",
                          color: "#B64C45",
                        }}
                        numberOfLines={1}
                        adjustsFontSizeToFit
                      >
                        {formatAmount(
                          expense.expense_amount ?? expense.amount ?? 0,
                        )}
                      </Text>
                    ) : null}

                    {/* Amount and expense actions */}
                    <View
                      style={{
                        position:
                          viewMode === "card" ? "absolute" : undefined,
                        right: viewMode === "card" ? 12 : undefined,
                        bottom: viewMode === "card" ? 12 : undefined,
                        flexDirection: "column",
                        alignItems: "flex-end",
                        marginLeft: 10,
                        gap: 6,
                      }}
                    >
                      {viewMode !== "card" ? (
                        <Text
                          style={{
                            fontSize: 15,
                            fontWeight: "800",
                            color: "#B64C45",
                          }}
                          numberOfLines={1}
                          adjustsFontSizeToFit
                        >
                          {formatAmount(
                            expense.expense_amount ?? expense.amount ?? 0,
                          )}
                        </Text>
                      ) : null}
                      <View
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          justifyContent: "flex-end",
                          gap: 8,
                        }}
                      >
                      <ActionIconButton
                        action="view"
                        label={`View ${expense.title || "expense"}`}
                        onPress={(event) => {
                          event.stopPropagation();
                          router.push({
                            pathname: "/expenses/[id]",
                            params: { id: String(expense.id) },
                          });
                        }}
                      />
                      <ActionIconButton
                        action="edit"
                        label={`Edit ${expense.title || "expense"}`}
                        onPress={(event) => {
                          event.stopPropagation();
                          router.push({
                            pathname: "/expense-form" as any,
                            params: { edit: String(expense.id) },
                          });
                        }}
                      />
                      <ActionIconButton
                        action="delete"
                        label={`Delete ${expense.title || "expense"}`}
                        onPress={(event) => {
                          event.stopPropagation();
                          handleDeleteExpense(expense);
                        }}
                      />
                      </View>
                    </View>
                  </View>
                );
              })}
                  </View>
                </View>
              ))}
            </View>
          )}
          {totalPages > 1 ? (
            <View style={{ alignItems: "center", gap: 12, marginTop: 8 }}>
              <Text style={{ color: Colors.textSecondary, fontSize: 12 }}>
                Showing {(displayedPage - 1) * expensesPerPage + 1}–
                {Math.min(displayedPage * expensesPerPage, visibleExpenses.length)} of{" "}
                {visibleExpenses.length} expenses
              </Text>
              <Pagination
                currentPage={displayedPage}
                totalPages={totalPages}
                onPageChange={setCurrentPage}
              />
            </View>
          ) : null}
          </ScrollView>
        )}
      </View>

      <AddButton
        accessibilityLabel="Add expense"
        accessibilityHint="Opens the new expense form"
        onPress={() =>
          router.push({
            pathname: "/expense-form" as any,
            params: { create: "1" },
          })
        }
      />

      {/* ── Category Filter Modal ── */}
      <Modal
        visible={isFilterSheetVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setIsFilterSheetVisible(false)}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: "rgba(15, 23, 42, 0.45)",
            justifyContent: "flex-end",
          }}
        >
          <View
            style={{
              backgroundColor: "#FFFFFF",
              borderTopLeftRadius: 28,
              borderTopRightRadius: 28,
              paddingHorizontal: 16,
              paddingTop: 12,
              paddingBottom: insets.bottom + 20,
              maxHeight: "78%",
            }}
          >
            <View
              style={{
                width: 44,
                height: 4,
                borderRadius: 2,
                backgroundColor: "#E2E8F0",
                alignSelf: "center",
                marginBottom: 16,
              }}
            />
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: 14,
              }}
            >
              <Text
                style={{ fontSize: 20, fontWeight: "800", color: "#1E293B" }}
              >
                Filter by category
              </Text>
              <Pressable
                onPress={() => setIsFilterSheetVisible(false)}
                hitSlop={10}
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 16,
                  backgroundColor: "#F1F5F9",
                  justifyContent: "center",
                  alignItems: "center",
                }}
              >
                <Ionicons name="close" size={16} color="#475569" />
              </Pressable>
            </View>

            <View className="mb-3 flex-row items-center rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3">
              <Ionicons name="search-outline" size={17} color="#667085" />
              <TextInput
                accessibilityLabel="Search categories in filter"
                value={categoryFilterSearch}
                onChangeText={setCategoryFilterSearch}
                placeholder="Search categories"
                placeholderTextColor="#98A2B3"
                className="h-11 flex-1 px-2 text-sm text-[#25332C]"
                autoCapitalize="none"
                autoCorrect={false}
              />
              {categoryFilterSearch ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Clear category search"
                  onPress={() => setCategoryFilterSearch("")}
                  hitSlop={8}
                >
                  <Ionicons name="close-circle" size={18} color="#667085" />
                </Pressable>
              ) : null}
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              {["All", ...categoryOptions]
                .filter((item) =>
                  item.toLowerCase().includes(categoryFilterSearch.trim().toLowerCase()),
                )
                .map((item) => {
                const active = selectedCategory === item;
                return (
                  <Pressable
                    key={item}
                    onPress={() => {
                      setCurrentPage(1);
                      setSelectedCategory(item);
                      setIsFilterSheetVisible(false);
                    }}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                      backgroundColor: active ? "#E8F5E9" : "#F8FAFC",
                      borderWidth: 1,
                      borderColor: active ? "#B7DFC5" : "#E2E8F0",
                      borderRadius: 14,
                      paddingHorizontal: 14,
                      paddingVertical: 12,
                      marginBottom: 10,
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 15,
                        fontWeight: active ? "800" : "600",
                        color: "#1E293B",
                      }}
                    >
                      {item}
                    </Text>
                    {active && (
                      <Ionicons name="checkmark" size={18} color="#1B4332" />
                    )}
                  </Pressable>
                );
              })}
              {categoryFilterSearch &&
              !["All", ...categoryOptions].some((item) =>
                item
                  .toLowerCase()
                  .includes(categoryFilterSearch.trim().toLowerCase()),
              ) ? (
                <Text className="py-6 text-center text-sm text-[#667085]">
                  No categories found
                </Text>
              ) : null}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {isModalVisible && (
        <View
          className="absolute inset-0 z-50 bg-white"
          style={{ paddingBottom: isStandaloneExpenseForm ? 0 : insets.bottom }}
        >
          <View style={{ flex: 1 }}>
            <LinearGradient
              colors={
                isStandaloneExpenseForm
                  ? Colors.greenGradient
                  : [Colors.white, Colors.white]
              }
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={{
                position: "absolute",
                top: 0,
                right: 0,
                bottom: 0,
                left: 0,
              }}
            />
            <NativeSafeAreaView
              edges={isStandaloneExpenseForm ? ["bottom"] : []}
              style={{
                flex: 1,
                backgroundColor: isStandaloneExpenseForm
                  ? "transparent"
                  : Colors.greenGradient[0],
              }}
            >
              <KeyboardAvoidingView
                behavior={Platform.OS === "ios" ? "padding" : "height"}
                style={{ flex: 1 }}
              >
          <View
            style={{
              backgroundColor: "#FFFFFF",
              paddingHorizontal: 20,
              paddingBottom: 12,
              flex: 1,
            }}
          >
            <CommonScreenHeader
              title="Add New Expense"
              disabled={saving}
              onBack={closeExpenseForm}
              style={{
                marginHorizontal: -20,
                marginBottom: 12,
              }}
            />
            <ScrollView
              style={{ flex: 1, minHeight: 0 }}
              contentContainerStyle={{ paddingBottom: 16 }}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              automaticallyAdjustKeyboardInsets
              keyboardDismissMode="none"
            >
              <FormField
                label="Expense title *"
                value={form.title}
                onChangeText={(text) =>
                  setForm((current) => ({ ...current, title: text }))
                }
                placeholder="e.g. Grocery, Petrol…"
              />

              <FormField
                label="Expense amount (₹) *"
                value={form.expense_amount}
                onChangeText={(text) =>
                  setForm((current) => ({ ...current, expense_amount: text }))
                }
                placeholder="0.00"
                keyboardType="decimal-pad"
              />

              <PopupSelect
                label="Transfer Amount"
                placeholder="Select Transfer Amount"
                options={transferAmountOptions}
                value={form.transfer_id}
                error={formErrors.transfer_amount}
                onChange={(transferId) => {
                  const selectedTransfer = transfers.find(
                    (transfer) => String(transfer.id) === transferId,
                  );

                  setFormErrors((current) => ({ ...current, transfer_amount: "" }));
                  setFundingIncomeId("");
                  setFundingExtraAmount("");
                  setFundingPurpose("");
                  setFundingReason("");
                  setFundingDate(formatLocalDate(new Date()));
                  if (transferId) void fetchTransferFundingOptions();
                  setForm((current) => ({
                    ...current,
                    transfer_id: transferId,
                    transfer_amount: selectedTransfer
                      ? String(getTransferBalance(selectedTransfer))
                      : "",
                  }));
                }}
              />

              {Number(form.transfer_amount) > 0 ? (
                <View
                  style={{
                    marginBottom: 16,
                    padding: 14,
                    borderRadius: 16,
                    borderWidth: 1,
                    borderColor: "#E2E8F0",
                    backgroundColor: "#F8FAFC",
                  }}
                >
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      marginBottom: 8,
                      gap: 6,
                    }}
                  >
                    <Ionicons
                      name="information-circle-outline"
                      size={15}
                      color="#64748B"
                    />
                    <Text
                      style={{
                        color: "#64748B",
                        fontSize: 11,
                        fontWeight: "800",
                        textTransform: "uppercase",
                      }}
                    >
                      Live calculation
                    </Text>
                  </View>
                  <View
                    style={{
                      flexDirection: "row",
                      justifyContent: "space-between",
                      paddingVertical: 8,
                      borderBottomWidth: 1,
                      borderBottomColor: "#E2E8F0",
                    }}
                  >
                    <Text style={{ color: "#64748B", fontSize: 13 }}>
                      Selected transfer amount
                    </Text>
                    <Text style={{ color: "#D97706", fontWeight: "800" }}>
                      {formatAmount(Number(form.transfer_amount))}
                    </Text>
                  </View>
                  <View
                    style={{
                      flexDirection: "row",
                      justifyContent: "space-between",
                      paddingVertical: 8,
                      borderBottomWidth: 1,
                      borderBottomColor: "#E2E8F0",
                    }}
                  >
                    <Text style={{ color: "#64748B", fontSize: 13 }}>
                      Expense amount
                    </Text>
                    <Text style={{ color: "#E11D48", fontWeight: "800" }}>
                      {Number(form.expense_amount) > 0
                        ? `− ${formatAmount(Number(form.expense_amount))}`
                        : "Enter expense above"}
                    </Text>
                  </View>
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                      marginTop: 4,
                      paddingHorizontal: 10,
                      paddingVertical: 9,
                      borderRadius: 10,
                      backgroundColor:
                        Number(form.expense_amount) > 0 &&
                        Number(form.expense_amount) <=
                          Number(form.transfer_amount)
                          ? "#DCFCE7"
                          : Number(form.expense_amount) >
                              Number(form.transfer_amount)
                            ? "#FEE2E2"
                            : "#F1F5F9",
                    }}
                  >
                    <Text style={{ color: "#334155", fontWeight: "800" }}>
                      {Number(form.expense_amount) >
                      Number(form.transfer_amount)
                        ? "Over budget"
                        : "Remaining balance"}
                    </Text>
                    <Text
                      style={{
                        color:
                          Number(form.expense_amount) >
                          Number(form.transfer_amount)
                            ? "#DC2626"
                            : "#16A34A",
                        fontSize: 17,
                        fontWeight: "900",
                      }}
                    >
                      {formatAmount(
                        Number(form.transfer_amount) -
                          (Number(form.expense_amount) || 0),
                      )}
                    </Text>
                  </View>
                </View>
              ) : null}

              {form.transfer_id ? (
                <View
                  style={{
                    marginBottom: 16,
                    padding: 14,
                    borderRadius: 16,
                    borderWidth: 1,
                    borderColor: "#D8E8DA",
                    backgroundColor: "#F4F8F5",
                  }}
                >
                  <Text
                    style={{
                      marginBottom: 12,
                      color: Colors.textPrimary,
                      fontSize: 16,
                      fontWeight: "800",
                    }}
                  >
                    Add extra amount
                  </Text>
                  <PopupSelect
                    label="Income source"
                    placeholder="Select income source"
                    required
                    options={incomeSources.map((income) => ({
                      label: income.title,
                      value: String(income.id),
                      description: `${formatAmount(income.remaining_amount ?? income.amount)} available`,
                    }))}
                    value={fundingIncomeId}
                    onChange={setFundingIncomeId}
                  />
                  {selectedFundingIncome ? (
                    <View
                      style={{
                        marginBottom: 12,
                        padding: 10,
                        borderRadius: 10,
                        backgroundColor: "#EAF5EC",
                      }}
                    >
                      <Text style={{ color: "#526058", fontSize: 12 }}>
                        Available income balance
                      </Text>
                      <Text
                        style={{
                          marginTop: 2,
                          color: "#25805A",
                          fontSize: 15,
                          fontWeight: "800",
                        }}
                      >
                        {formatAmount(fundingAvailableBalance)}
                      </Text>
                    </View>
                  ) : null}
                  <FormField
                    label="New extra amount *"
                    value={fundingExtraAmount}
                    onChangeText={setFundingExtraAmount}
                    placeholder="0.00"
                    keyboardType="decimal-pad"
                  />
                  <PopupSelect
                    label="Purpose"
                    placeholder="Select purpose"
                    required
                    options={transferPurposes.length ? transferPurposes : ["Other"]}
                    value={fundingPurpose}
                    onChange={setFundingPurpose}
                  />
                  <FormField
                    label="Reason *"
                    value={fundingReason}
                    onChangeText={setFundingReason}
                    placeholder="Add a note about this transfer"
                    multiline
                  />
                  <DateTimePickerComponent
                    mode="date"
                    compact
                    value={parseLocalDate(fundingDate)}
                    onChange={(date) => {
                      if (date) setFundingDate(formatLocalDate(date));
                    }}
                    label="Transfer Date"
                    placeholder="Select transfer date"
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{
                      disabled: fundingTransfer,
                      busy: fundingTransfer,
                    }}
                    disabled={fundingTransfer}
                    onPress={() => void submitTransferFunding()}
                    style={{
                      minHeight: 46,
                      marginTop: 12,
                      alignItems: "center",
                      justifyContent: "center",
                      borderRadius: 12,
                      backgroundColor: Colors.primary,
                      opacity: fundingTransfer ? 0.7 : 1,
                    }}
                  >
                    {fundingTransfer ? (
                      <ButtonLoadingIndicator />
                    ) : (
                      <Text
                        style={{
                          color: Colors.white,
                          fontSize: 14,
                          fontWeight: "800",
                        }}
                      >
                        Add extra amount
                      </Text>
                    )}
                  </Pressable>
                </View>
              ) : null}

              <PopupSelect
                label="Category"
                placeholder="Select Category"
                options={expenseFormCategoryOptions}
                value={form.category}
                error={formErrors.category}
                onChange={(item) => {
                  setFormErrors((current) => ({ ...current, category: "" }));
                  setForm((current) => ({
                    ...current,
                    category: item,
                    from: isTravelCategory(item) ? current.from : "",
                    to: isTravelCategory(item) ? current.to : "",
                  }));
                }}
              />

              {isTravelCategory(form.category) ? (
                <View style={{ marginBottom: 4 }}>
                  <FormField
                    label="From location"
                    value={form.from}
                    onChangeText={(text) =>
                      setForm((current) => ({ ...current, from: text }))
                    }
                    placeholder="Starting point"
                  />
                  <FormField
                    label="To location"
                    value={form.to}
                    onChangeText={(text) =>
                      setForm((current) => ({ ...current, to: text }))
                    }
                    placeholder="Destination"
                  />
                </View>
              ) : null}

              <PopupSelect
                label="Payment Type"
                placeholder="Select Payment Type"
                options={paymentTypeOptions}
                value={form.payment_method}
                error={formErrors.payment_method}
                onChange={(value) => {
                  setFormErrors((current) => ({ ...current, payment_method: "" }));
                  setForm((current) => ({ ...current, payment_method: value }));
                }}
              />

              <FormField
                label="Location"
                value={form.location}
                onChangeText={(text) =>
                  setForm((current) => ({
                    ...current,
                    location: text,
                  }))
                }
                placeholder="Where was this expense?"
              />

              <View>
                <DateTimePickerComponent
                  mode="datetime"
                  compact
                  value={parseLocalDateTime(form.date, form.time)}
                  onChange={(date) => {
                    if (!date) return;
                    setForm((current) => ({
                      ...current,
                      date: formatLocalDate(date),
                      time: formatLocalTime(date),
                    }));
                  }}
                  label="Date & Time"
                  placeholder="Select date and time"
                />
              </View>

              <FormField
                label="Notes"
                value={form.notes}
                onChangeText={(text) =>
                  setForm((current) => ({ ...current, notes: text }))
                }
                placeholder="Optional details…"
                multiline
              />

              <View style={{ marginBottom: 12 }}>
                <ModalSectionLabel label="Attachment / Receipt (Optional)" />
                {attachment ? (
                  <UploadFilePreview
                    uri={attachment.uri}
                    name={attachment.name}
                    mimeType={attachment.mimeType}
                    onOpen={() => void openAttachmentPreview(attachment.uri)}
                    onRemove={() => setAttachment(null)}
                    removeLabel="Remove receipt attachment"
                  />
                ) : null}
                <Pressable
                  onPress={() => void pickAttachment()}
                  style={{
                    minHeight: 46,
                    paddingHorizontal: 12,
                    borderWidth: 1,
                    borderStyle: "dashed",
                    borderColor: Colors.sage,
                    borderRadius: 12,
                    backgroundColor: "#F4F8F5",
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 8,
                  }}
                >
                  <Ionicons
                    name="attach-outline"
                    size={19}
                    color={Colors.forest}
                  />
                  <Text
                    numberOfLines={1}
                    style={{
                      flex: 1,
                      color: Colors.forest,
                      fontWeight: "700",
                      textAlign: "center",
                    }}
                  >
                    {attachment
                      ? "Replace receipt attachment"
                      : "Choose an image or PDF receipt"}
                  </Text>
                </Pressable>
              </View>

              <View style={{ flexDirection: "row", gap: 10, marginTop: 12 }}>
                <Pressable
                    onPress={closeExpenseForm}
                  disabled={saving}
                  style={{
                    flex: 1,
                    height: 54,
                    borderRadius: 14,
                    borderWidth: 1,
                    borderColor: "#CBD5E1",
                    justifyContent: "center",
                    alignItems: "center",
                    backgroundColor: "#FFFFFF",
                    opacity: saving ? 0.6 : 1,
                  }}
                >
                  <Text style={{ color: "#475569", fontWeight: "700" }}>
                    Cancel
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => void handleCreateExpense()}
                  disabled={saving}
                  style={{
                    flex: 1.5,
                    borderRadius: 14,
                    height: 54,
                    justifyContent: "center",
                    alignItems: "center",
                    opacity: saving ? 0.7 : 1,
                    overflow: "hidden",
                    backgroundColor: "#1B4332",
                    shadowColor: "#1B4332",
                    shadowOffset: { width: 0, height: 6 },
                    shadowOpacity: 0.35,
                    shadowRadius: 12,
                    elevation: 8,
                    flexDirection: "row",
                    gap: 8,
                  }}
                >
                  <Ionicons
                    name={
                      saving ? "hourglass-outline" : "checkmark-circle-outline"
                    }
                    size={20}
                    color="#FFFFFF"
                  />
                  <Text
                    style={{
                      color: "#FFFFFF",
                      fontWeight: "800",
                      fontSize: 16,
                      letterSpacing: 0.3,
                    }}
                  >
                    {saving
                      ? editingExpenseId === null
                        ? "Saving…"
                        : "Updating…"
                      : editingExpenseId === null
                        ? "Save Expense"
                        : "Update Expense"}
                  </Text>
                </Pressable>
              </View>
            </ScrollView>

              </View>
              </KeyboardAvoidingView>
            </NativeSafeAreaView>
          </View>
        </View>
      )}

      {/* ── Filter Bottom Sheet ── */}
      <Modal
        visible={isFilterSheetVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setIsFilterSheetVisible(false)}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: "rgba(0,0,0,0.5)",
            justifyContent: "flex-end",
          }}
        >
          <View
            style={{
              backgroundColor: "#FFFFFF",
              borderTopLeftRadius: 30,
              borderTopRightRadius: 30,
              paddingHorizontal: 20,
              paddingTop: 10,
              paddingBottom: insets.bottom + 20,
              maxHeight: "80%",
            }}
          >
            {/* Drag handle */}
            <View
              style={{
                width: 40,
                height: 4,
                borderRadius: 2,
                backgroundColor: "#E2E8F0",
                alignSelf: "center",
                marginBottom: 16,
              }}
            />

            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 20,
              }}
            >
              <Text
                style={{ fontSize: 20, fontWeight: "800", color: "#1E293B" }}
              >
                Filter by Category
              </Text>
              <Pressable
                onPress={() => setIsFilterSheetVisible(false)}
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 16,
                  backgroundColor: "#F1F5F9",
                  justifyContent: "center",
                  alignItems: "center",
                }}
              >
                <Ionicons name="close" size={16} color="#64748B" />
              </Pressable>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              <View
                style={{
                  flexDirection: "row",
                  flexWrap: "wrap",
                  gap: 10,
                  marginBottom: 10,
                }}
              >
                {["All", ...categoryOptions].map((category) => {
                  const isSelected = selectedCategory === category;

                  return (
                    <Pressable
                      key={category}
                      onPress={() => {
                        setCurrentPage(1);
                        setSelectedCategory(category);
                        setIsFilterSheetVisible(false);
                      }}
                      style={{
                        paddingHorizontal: 16,
                        paddingVertical: 12,
                        backgroundColor: isSelected ? "#1B4332" : "#F8FAFC",
                        borderRadius: 16,
                        borderWidth: 1.5,
                        borderColor: isSelected ? "#1B4332" : "#E2E8F0",
                      }}
                    >
                      <Text
                        style={{
                          color: isSelected ? "#FFFFFF" : "#374151",
                          fontWeight: isSelected ? "700" : "600",
                          fontSize: 14,
                        }}
                      >
                        {category}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

/* ─────────────────────────────────────────
   Sub-components
───────────────────────────────────────── */

function HeroStatCard({
  title,
  subtitle,
  value,
  icon,
  iconBg,
  iconColor,
  trendPercent,
  trendText,
}: {
  title: string;
  subtitle: string;
  value: string;
  icon: keyof typeof Ionicons.glyphMap;
  iconBg: string;
  iconColor: string;
  trendPercent: string;
  trendText: string;
}) {
  const formattedValue = value.replace("₹", "₹ ");
  const [whole, fraction] = formattedValue.split(".");

  return (
    <View
      style={{
        flexGrow: 1,
        flexBasis: 145,
        minWidth: 145,
        backgroundColor: "#F8FCF8",
        borderRadius: 20,
        padding: 10,
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.05,
        shadowRadius: 12,
        elevation: 4,
        overflow: "hidden",
      }}
    >
      {/* Decorative wavy background approximation */}
      <View
        style={{
          position: "absolute",
          bottom: -20,
          left: -40,
          right: -40,
          height: "60%",
          backgroundColor: "#E8F5E9",
          borderTopLeftRadius: 150,
          borderTopRightRadius: 150,
          opacity: 0.6,
        }}
      />

      {/* Header Row */}
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: 8,
        }}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 10,
            flex: 1,
          }}
        >
          <View
            style={{
              width: 40,
              height: 40,
              borderRadius: 14,
              backgroundColor: iconBg,
              justifyContent: "center",
              alignItems: "center",
            }}
          >
            <Ionicons name={icon} size={22} color={iconColor} />
          </View>
          <View style={{ flex: 1 }}>
            <Text
              style={{ fontSize: 14, fontWeight: "900", color: "#000000" }}
              numberOfLines={1}
            >
              {title}
            </Text>
            <Text
              style={{ fontSize: 11, color: "#8b929c", marginTop: 2 }}
              numberOfLines={1}
            >
              {subtitle}
            </Text>
          </View>
        </View>
      </View>

      {/* Value */}
      <View
        style={{
          flexDirection: "row",
          alignItems: "baseline",
          marginBottom: 8,
        }}
      >
        <Text
          style={{
            fontSize: 24,
            fontWeight: "900",
            color: "#163316",
            letterSpacing: -0.5,
          }}
        >
          {whole}
        </Text>
        {fraction && (
          <Text style={{ fontSize: 18, fontWeight: "900", color: "#163316" }}>
            .{fraction}
          </Text>
        )}
      </View>

      {/* Trend Row */}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            backgroundColor: "#E3F0E4",
            paddingHorizontal: 8,
            paddingVertical: 4,
            borderRadius: 8,
          }}
        >
          <Ionicons name="trending-up" size={14} color="#337833" />
        </View>
        <Text style={{ fontSize: 13, fontWeight: "900", color: "#337833" }}>
          {trendPercent}
        </Text>
        <Text style={{ fontSize: 11, color: "#8b929c", flexShrink: 1 }}>
          {trendText}
        </Text>
      </View>
    </View>
  );
}

export function ExpenseDetailsContent({
  expense,
  loading,
  error,
  onRetry,
  onOpenAttachment,
}: {
  expense: ExpenseItem;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onOpenAttachment: (uri: string) => Promise<void>;
}) {
  const rawDate = expense.expense_date ?? expense.date ?? "";
  const { date: savedDate, time } = getExpenseDateTime(expense);
  const attachments = getExpenseAttachments(expense);
  const notes =
    (typeof expense.notes === "string" && expense.notes.trim()) ||
    (typeof expense.note === "string" && expense.note.trim()) ||
    (typeof expense.description === "string" && expense.description.trim()) ||
    "";
  const categorySource =
    expense.category ?? expense.category_name ?? expense.expense_category;
  const category = categorySource
    ? getExpenseCategoryName(categorySource)
    : "";
  const rawAmount = expense.expense_amount ?? expense.amount;
  const amount =
    rawAmount !== undefined && rawAmount !== null && String(rawAmount).trim()
      ? formatAmount(rawAmount as number | string)
      : "";
  const paymentMethod =
    (typeof expense.payment_method === "string" &&
      expense.payment_method.trim()) ||
    (typeof expense.paymentMethod === "string" &&
      expense.paymentMethod.trim()) ||
    "";
  const details = [
    ...(category
      ? [{
          label: "Category",
          value: category,
          icon: getCategoryIcon(category),
          iconColor: getCategoryAccent(category).color,
        }]
      : []),
    ...(rawDate
      ? [{
          label: "Date",
          value: savedDate
            ? formatDate(savedDate)
            : formatDate(String(rawDate)),
          icon: "calendar-outline" as const,
          iconColor: Colors.primary,
        }]
      : []),
    ...(time
      ? [{
          label: "Time",
          value: time,
          icon: "time-outline" as const,
          iconColor: Colors.primary,
        }]
      : []),
    ...(paymentMethod
      ? [{
          label: "Payment method",
          value: paymentMethod,
          icon: "card-outline" as const,
          iconColor: Colors.primary,
        }]
      : []),
    ...(typeof expense.location === "string" && expense.location.trim()
      ? [{
          label: "Location",
          value: expense.location.trim(),
          icon: "location-outline" as const,
          iconColor: Colors.primary,
        }]
      : []),
    ...(typeof expense.from === "string" && expense.from.trim()
      ? [{
          label: "From",
          value: expense.from.trim(),
          icon: "navigate-outline" as const,
          iconColor: Colors.primary,
        }]
      : []),
    ...(typeof expense.to === "string" && expense.to.trim()
      ? [{
          label: "To",
          value: expense.to.trim(),
          icon: "flag-outline" as const,
          iconColor: Colors.primary,
        }]
      : []),
    ...(expense.transfer_amount !== undefined &&
    Number(expense.transfer_amount) > 0
      ? [{
          label: "Transfer contribution",
          value: formatAmount(expense.transfer_amount),
          icon: "swap-horizontal-outline" as const,
          iconColor: Colors.primary,
        }]
      : []),
    ...(typeof expense.recurring === "string" && expense.recurring.trim()
      ? [{
          label: "Recurring",
          value: expense.recurring.trim(),
          icon: "repeat-outline" as const,
          iconColor: Colors.primary,
        }]
      : []),
    ...((expense.created_at || expense.createdAt)
      ? [{
          label: "Created",
          value: formatTimestamp(expense.created_at || expense.createdAt),
          icon: "add-circle-outline" as const,
          iconColor: Colors.primary,
        }]
      : []),
    ...((expense.updated_at || expense.updatedAt)
      ? [{
          label: "Last updated",
          value: formatTimestamp(expense.updated_at || expense.updatedAt),
          icon: "refresh-outline" as const,
          iconColor: Colors.primary,
        }]
      : []),
  ];
  const hasAdditionalDetails = Boolean(notes || attachments.length || details.length);

  return (
    <View style={{ width: "100%", gap: 12 }}>
      {loading ? (
        <View
          accessibilityLiveRegion="polite"
          style={expenseDetailNoticeStyle}
        >
          <ActivityIndicator size="small" color={Colors.primary} />
          <Text style={{ color: "#68736E", fontSize: 13 }}>
            Loading expense details…
          </Text>
        </View>
      ) : null}

      {error ? (
        <View style={[expenseDetailNoticeStyle, { backgroundColor: "#FFF4F2" }]}>
          <Text style={{ flex: 1, color: "#9B3E36", fontSize: 12 }}>
            {error} Showing the expense information already available.
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Retry loading expense details"
            onPress={onRetry}
            hitSlop={8}
          >
            <Text style={{ color: Colors.primary, fontWeight: "700" }}>
              Retry
            </Text>
          </Pressable>
        </View>
      ) : null}

      {amount ? (
        <View style={expenseAmountCardStyle}>
          <View style={{ flex: 1 }}>
            <Text style={expenseDetailLabelStyle}>Amount</Text>
            <Text style={expenseAmountValueStyle}>{amount}</Text>
          </View>
          <View style={expenseAmountIconStyle}>
            <Ionicons name="wallet-outline" size={23} color={Colors.primary} />
          </View>
        </View>
      ) : null}

      {details.map((detail) => (
        <View key={detail.label} style={expenseDetailRowStyle}>
          {detail.icon ? (
            <View
              style={[
                expenseDetailIconStyle,
                { backgroundColor: `${detail.iconColor}18` },
              ]}
            >
              <Ionicons
                name={detail.icon}
                size={18}
                color={detail.iconColor}
              />
            </View>
          ) : null}
          <View style={{ flex: 1 }}>
            <Text style={expenseDetailLabelStyle}>{detail.label}</Text>
            <Text style={expenseDetailValueStyle}>{detail.value}</Text>
          </View>
        </View>
      ))}

      {notes ? (
        <View style={expenseDetailSectionStyle}>
          <Text style={expenseDetailLabelStyle}>Description / notes</Text>
          <Text style={[expenseDetailValueStyle, { marginTop: 7 }]}>
            {notes}
          </Text>
        </View>
      ) : null}

      {attachments.length ? (
        <View style={expenseDetailSectionStyle}>
          <Text style={expenseDetailLabelStyle}>Receipt / attachment</Text>
          <View style={{ gap: 10, marginTop: 8 }}>
            {attachments.map((attachment) => (
              <UploadFilePreview
                key={attachment.uri}
                uri={attachment.uri}
                name={attachment.name}
                mimeType={attachment.mimeType}
                onOpen={() => void onOpenAttachment(attachment.uri)}
              />
            ))}
          </View>
        </View>
      ) : null}

      {!hasAdditionalDetails && !loading ? (
        <View style={expenseEmptyDetailStyle}>
          <Ionicons
            name="receipt-outline"
            size={27}
            color={Colors.sage}
          />
          <Text style={{ color: Colors.textSecondary, fontSize: 14 }}>
            No additional details available.
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const expenseDetailNoticeStyle = {
  width: "100%" as const,
  flexDirection: "row" as const,
  alignItems: "center" as const,
  gap: 10,
  padding: 12,
  borderRadius: 12,
  backgroundColor: "#F1F5F2",
};
const expenseAmountCardStyle = {
  width: "100%" as const,
  flexDirection: "row" as const,
  alignItems: "center" as const,
  padding: 18,
  borderRadius: 17,
  borderWidth: 1,
  borderColor: "#D8E8DA",
  backgroundColor: "#EFF7F0",
};
const expenseAmountIconStyle = {
  width: 46,
  height: 46,
  alignItems: "center" as const,
  justifyContent: "center" as const,
  borderRadius: 15,
  backgroundColor: Colors.white,
};
const expenseAmountValueStyle = {
  marginTop: 5,
  color: Colors.primaryDark,
  fontSize: 27,
  fontWeight: "800" as const,
};
const expenseDetailRowStyle = {
  width: "100%" as const,
  flexDirection: "row" as const,
  alignItems: "center" as const,
  gap: 12,
  minHeight: 64,
  padding: 13,
  borderRadius: 14,
  borderWidth: 1,
  borderColor: "#E4EBE5",
  backgroundColor: "#FAFCFA",
};
const expenseDetailIconStyle = {
  width: 38,
  height: 38,
  alignItems: "center" as const,
  justifyContent: "center" as const,
  borderRadius: 12,
};
const expenseDetailSectionStyle = {
  width: "100%" as const,
  padding: 14,
  borderRadius: 14,
  borderWidth: 1,
  borderColor: "#E4EBE5",
  backgroundColor: "#FAFCFA",
};
const expenseDetailLabelStyle = {
  color: "#728078",
  fontSize: 11,
  fontWeight: "800" as const,
  letterSpacing: 0.7,
  textTransform: "uppercase" as const,
};
const expenseDetailValueStyle = {
  marginTop: 4,
  color: Colors.textPrimary,
  fontSize: 15,
  lineHeight: 21,
  fontWeight: "700" as const,
};
const expenseEmptyDetailStyle = {
  width: "100%" as const,
  minHeight: 110,
  alignItems: "center" as const,
  justifyContent: "center" as const,
  gap: 8,
  padding: 18,
  borderRadius: 14,
  backgroundColor: "#F5F8F5",
};

function ModalSectionLabel({ label }: { label: string }) {
  return <FormLabel>{label}</FormLabel>;
}
