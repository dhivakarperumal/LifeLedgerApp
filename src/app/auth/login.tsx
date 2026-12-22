import Ionicons from "@expo/vector-icons/Ionicons";
import { Image as ExpoImage } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useLocalSearchParams, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { ArrowLeft } from "lucide-react-native";
import { useState } from "react";
import {
    Alert,
    Image,
    Pressable,
    StyleSheet,
    Text,
    View,
    useWindowDimensions,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, {
    Defs,
    Ellipse,
    Path,
    RadialGradient,
    Stop,
} from "react-native-svg";
import { getApiErrorMessage, loginWithIdentifier } from "../../api";
import ConfirmPopup from "../../components/ConfirmPopup";
import { ButtonLoadingIndicator } from "../../components/ButtonLoadingIndicator";
import { FormInput, FormLabel } from "../../components/FormControls";
import { KeyboardAwareFormScrollView } from "../../components/KeyboardAwareFormScrollView";
import { Colors } from "../../constants/colors";


// ─── Main screen ──────────────────────────────────────────────────────────────
export default function LoginScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const headerHeight = Math.max(
    Math.min(Math.max(Math.round(width / 1.5), 240), 320),
    insets.top + 190,
  );
  const params = useLocalSearchParams<{ successMessage?: string | string[] }>();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const successMessage =
    typeof params.successMessage === "string"
      ? params.successMessage
      : Array.isArray(params.successMessage)
        ? params.successMessage[0] ?? ""
        : "";
  const showSuccessPopup = Boolean(successMessage);

  const handleSubmit = async () => {
    if (isSubmitting) return;

    if (!identifier.trim() || !password) {
      Alert.alert(
        "Missing details",
        "Enter your email or mobile number and password.",
      );
      return;
    }

    setIsSubmitting(true);
    try {
      await loginWithIdentifier(identifier, password);
      router.replace({
        pathname: "/tabs",
        params: { successMessage: "Logged in successfully." },
      });
    } catch (error) {
      Alert.alert(
        "Login failed",
        getApiErrorMessage(error, "Please check your details and try again."),
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SafeAreaView edges={["bottom"]} className="flex-1 bg-[#F2F5EA]">
      <StatusBar style="dark" />
      <LinearGradient
        colors={["#F5F8EE", "#F9FAF3", "#E0EACE"]}
        locations={[0, 0.5, 1]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        pointerEvents="none"
        style={StyleSheet.absoluteFill}
      />
      <Svg
        width="100%"
        height="100%"
        viewBox="0 0 390 844"
        preserveAspectRatio="none"
        pointerEvents="none"
        style={StyleSheet.absoluteFill}
      >
        <Defs>
          <RadialGradient id="glowSageTop" cx="50%" cy="50%" r="50%">
            <Stop offset="0%" stopColor="#CADBB2" stopOpacity="0.58" />
            <Stop offset="100%" stopColor="#CADBB2" stopOpacity="0" />
          </RadialGradient>
          <RadialGradient id="glowWarmLeft" cx="50%" cy="50%" r="50%">
            <Stop offset="0%" stopColor="#F8EDCC" stopOpacity="0.55" />
            <Stop offset="100%" stopColor="#F8EDCC" stopOpacity="0" />
          </RadialGradient>
          <RadialGradient id="glowSageBottom" cx="50%" cy="50%" r="50%">
            <Stop offset="0%" stopColor="#C6DBAE" stopOpacity="0.52" />
            <Stop offset="100%" stopColor="#C6DBAE" stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Ellipse cx="355" cy="340" rx="240" ry="240" fill="url(#glowSageTop)" />
        <Ellipse cx="20" cy="510" rx="260" ry="250" fill="url(#glowWarmLeft)" />
        <Ellipse
          cx="340"
          cy="670"
          rx="220"
          ry="210"
          fill="url(#glowSageBottom)"
        />
      </Svg>
      <ConfirmPopup
        visible={showSuccessPopup}
        type="success"
        message={successMessage || "Logged in successfully."}
        onConfirm={() => router.setParams({ successMessage: undefined })}
      />
      <KeyboardAwareFormScrollView
        contentContainerStyle={{ paddingBottom: 0 }}
      >
        <View
          className="overflow-hidden bg-[#DFE7C8]"
          style={{
            height: headerHeight,
            borderBottomLeftRadius: 38,
            borderBottomRightRadius: 38,
          }}
        >
          <ExpoImage
            source={require("../../../assets/images/bgbanner.png")}
            contentFit="cover"
            contentPosition="center"
            accessible={false}
            accessibilityElementsHidden
            importantForAccessibility="no"
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              {
                borderBottomLeftRadius: 38,
                borderBottomRightRadius: 38,
              },
            ]}
          />
          <LinearGradient
            colors={["rgba(242, 245, 234, 0.52)", "rgba(242, 245, 234, 0)"]}
            start={{ x: 0.5, y: 0 }}
            end={{ x: 0.5, y: 1 }}
            pointerEvents="none"
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              right: 0,
              height: insets.top + 22,
            }}
          />

          <View
            className="flex-1 items-center justify-center"
            style={{
              paddingLeft: "37%",
              paddingRight: 18,
              paddingTop: insets.top + 8,
              paddingBottom: 18,
            }}
          >
            <View
              className="h-[62px] w-[62px] overflow-hidden rounded-full border-[3px] border-white bg-white"
              style={{
                shadowColor: "#1D2B23",
                shadowOpacity: 0.14,
                shadowRadius: 8,
                shadowOffset: { width: 0, height: 3 },
                elevation: 4,
              }}
            >
              <Image
                source={require("../../../assets/images/logo.png")}
                accessibilityLabel="Life Ledger logo"
                resizeMode="cover"
                className="h-full w-full rounded-full"
              />
            </View>
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.85}
              className="mt-2 text-center text-[27px] font-extrabold leading-[32px] text-[#1D2B23]"
            >
              LifeLedger
            </Text>
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
              className="mt-1 text-center text-[9.5px] font-bold tracking-[0.15em] text-[#4A584F]"
            >
              LOG IN TO YOUR ACCOUNT
            </Text>
          </View>
        </View>

        <View className="mx-5 mt-8">
          <View className="mt-2 mb-5">
            <FormLabel color="#4B5563">Email</FormLabel>
            <View
              className="h-16 flex-row items-center rounded-[32px] border border-[#D3DEC0] bg-white/95 px-5"
              style={{
                shadowColor: "#264B2A",
                shadowOpacity: 0.05,
                shadowRadius: 8,
                shadowOffset: { width: 0, height: 2 },
                elevation: 1,
              }}
            >
              <FormInput
                bordered={false}
                value={identifier}
                onChangeText={setIdentifier}
                accessibilityLabel="Email Address"
                placeholder="Enter email address"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="username"
                keyboardType="email-address"
                returnKeyType="next"
                selectionColor={Colors.primary}
                className="flex-1 text-[15px] font-semibold text-[#263238]"
              />
            </View>
          </View>

          <View className="mt-2 mb-5">
            <FormLabel color="#4B5563">Password</FormLabel>
            <View
              className="h-16 flex-row items-center rounded-[32px] border border-[#D3DEC0] bg-white/95 px-5"
              style={{
                shadowColor: "#264B2A",
                shadowOpacity: 0.05,
                shadowRadius: 8,
                shadowOffset: { width: 0, height: 2 },
                elevation: 1,
              }}
            >
              <FormInput
                bordered={false}
                value={password}
                onChangeText={setPassword}
                accessibilityLabel="Password"
                placeholder="Enter password"
                secureTextEntry={!showPassword}
                autoComplete="current-password"
                returnKeyType="done"
                onSubmitEditing={handleSubmit}
                selectionColor={Colors.primary}
                className="flex-1 text-[15px] font-semibold text-[#263238]"
              />
              <Pressable
                hitSlop={10}
                onPress={() => setShowPassword((v) => !v)}
                className="h-9 w-9 items-center justify-center rounded-full bg-[#EDF1E0]"
                accessibilityLabel={
                  showPassword ? "Hide password" : "Show password"
                }
              >
                <Ionicons
                  name={showPassword ? "eye-off-outline" : "eye-outline"}
                  size={20}
                  color={Colors.primary}
                />
              </Pressable>
            </View>
          </View>

          <View className="mb-5">
            <Pressable
              disabled={isSubmitting}
              onPress={() =>
                Alert.alert(
                  "Coming soon",
                  "Password recovery is not yet available.",
                )
              }
            >
              <Text className="text-[13px] font-bold tracking-[0.08em] text-[#366039]">
                Forgot Password?
              </Text>
            </Pressable>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={isSubmitting ? "Signing In..." : "Sign In"}
            disabled={isSubmitting}
            onPress={handleSubmit}
            style={({ pressed }) => ({
              backgroundColor: pressed
                ? Colors.primaryDark
                : Colors.primary,
              opacity: isSubmitting ? 0.75 : 1,
              shadowColor: Colors.primaryDark,
              shadowOpacity: pressed || isSubmitting ? 0 : 0.45,
              shadowRadius: 14,
              shadowOffset: { width: 0, height: 6 },
              elevation: pressed || isSubmitting ? 0 : 8,
            })}
            className="mb-6 mt-2 h-[60px] flex-row items-center justify-center gap-3 rounded-full px-4 bg-[#366039]"
          >
            {isSubmitting ? (
              <ButtonLoadingIndicator size={18} />
            ) : null}
            <Text className="text-[17px] font-extrabold tracking-[0.22em] text-white">
              {isSubmitting ? "Signing In..." : "Sign In"}
            </Text>
          </Pressable>

          <View className="flex-row flex-wrap items-center justify-center gap-x-1">
            <Text className="text-[12px] font-bold tracking-[0.08em] text-[#707982]">
              Don&apos;t have an account?
            </Text>
            <Pressable
              disabled={isSubmitting}
              onPress={() => router.push("/auth/register")}
              className="min-h-10 justify-center px-2 active:opacity-60"
            >
              <Text className="text-[12px] font-extrabold tracking-[0.08em] text-[#366039] underline">
                Sign Up
              </Text>
            </Pressable>
          </View>
        </View>

        <View className="mt-auto pt-8">
          <View className="mx-8 flex-row items-center gap-3">
            <View className="h-[1px] flex-1 bg-[#D1DABB]" />
            <Text className="text-[10px] font-bold tracking-[0.2em] text-[#4A634C]">
              ALL IN ONE
            </Text>
            <View className="h-[1px] flex-1 bg-[#D1DABB]" />
          </View>

          <View className="mx-5 mt-3.5 flex-row items-center gap-2.5">
            {[
              { icon: "wallet-outline" as const, label: "Expenses" },
              { icon: "images-outline" as const, label: "Memories" },
              { icon: "book-outline" as const, label: "Diary" },
            ].map((item) => (
              <View
                key={item.label}
                className="flex-1 flex-row items-center justify-center gap-1.5 rounded-full border border-[#D3DEC0] bg-white/85 py-2"
              >
                <Ionicons name={item.icon} size={14} color={Colors.primary} />
                <Text
                  numberOfLines={1}
                  className="text-[11px] font-bold text-[#366039]"
                >
                  {item.label}
                </Text>
              </View>
            ))}
          </View>

          <View className="mt-1 h-[84px] justify-end">
            <Svg
              width="100%"
              height={84}
              viewBox="0 0 390 84"
              preserveAspectRatio="none"
              style={StyleSheet.absoluteFill}
              pointerEvents="none"
            >
              <Path
                d="M0 30 C100 0, 260 62, 390 24 L390 84 L0 84 Z"
                fill="#DAE8C4"
                fillOpacity={0.78}
              />
              <Path
                d="M0 48 C120 78, 255 14, 390 46 L390 84 L0 84 Z"
                fill="#C4D8AA"
                fillOpacity={0.9}
              />
            </Svg>
            <View className="mb-[18px] flex-row items-center justify-center gap-2.5">
              <Text className="text-[11px] font-bold tracking-[0.1em] text-[#2E4A31]">
                Track
              </Text>
              <View className="h-1 w-1 rounded-full bg-[#C9A34E]" />
              <Text className="text-[11px] font-bold tracking-[0.1em] text-[#2E4A31]">
                Remember
              </Text>
              <View className="h-1 w-1 rounded-full bg-[#C9A34E]" />
              <Text className="text-[11px] font-bold tracking-[0.1em] text-[#2E4A31]">
                Reflect
              </Text>
            </View>
          </View>
        </View>
      </KeyboardAwareFormScrollView>
    </SafeAreaView>
  );
}
