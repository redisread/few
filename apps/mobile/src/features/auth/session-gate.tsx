import { Fragment, type ReactNode, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button } from "../../components/ui/button";
import { colors, outline } from "../../theme/tokens";
import { authClient, authConfig } from "./client";
import { endSession } from "./end-session";
import { type AuthMode, submitAuthentication } from "./flow";

export function SessionGate({ children }: { children: ReactNode }) {
  const session = authClient.useSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const [mode, setMode] = useState<AuthMode>("login");
  const [message, setMessage] = useState("");
  const [resendSeconds, setResendSeconds] = useState(0);
  useEffect(() => {
    if (!resendSeconds) return;
    const timer = setTimeout(() => setResendSeconds((value) => Math.max(0, value - 1)), 1000);
    return () => clearTimeout(timer);
  }, [resendSeconds]);
  async function enterDemo() {
    if (busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await authClient.$fetch("/sign-in/demo", {
        method: "POST",
        body: {},
        headers: { Origin: new URL(authConfig.baseURL).origin },
      });
      if (result.error) setError(result.error.message || "演示账号暂时不可用");
      else {
        setPassword("");
        await session.refetch();
      }
    } catch {
      setError("连接失败，请重试。");
    } finally {
      setBusy(false);
    }
  }
  function switchMode(next: AuthMode) {
    setMode(next);
    setError("");
    setMessage("");
    setPassword("");
  }
  async function submit() {
    if (busy || (mode === "verify" && resendSeconds > 0)) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await submitAuthentication(
        mode,
        { email, password },
        authClient,
        authConfig.baseURL,
      );
      setMode(result.mode);
      setError(result.error);
      setMessage(result.message);
      if (result.mode === "verify") {
        setPassword("");
        if (!result.error) setResendSeconds(60);
      }
      if (result.authenticated) {
        setPassword("");
        await session.refetch();
      }
    } finally {
      setBusy(false);
    }
  }
  if (session.data?.user.emailVerified && !session.error)
    return <Fragment key={session.data.user.id}>{children}</Fragment>;
  const title = {
    login: "登录你的衣橱",
    signup: "创建衣谱账号",
    verify: "请验证邮箱",
    forgot: "找回密码",
  }[mode];
  const action = {
    login: "登录",
    signup: "注册",
    verify: resendSeconds ? `${resendSeconds} 秒后可重发` : "重新发送验证邮件",
    forgot: "发送重置邮件",
  }[mode];
  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        style={styles.safe}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
          <Text style={styles.brand}>
            衣谱 <Text style={styles.wordmark}>Palette</Text>
          </Text>
          <Text style={styles.title}>留下喜欢，穿得自在。</Text>
          {session.isPending ? (
            <View style={styles.card}>
              <ActivityIndicator color={colors.primary} />
              <Text style={styles.body}>正在确认登录状态…</Text>
            </View>
          ) : session.error ? (
            <View style={styles.card}>
              <Text style={styles.body}>
                暂时无法确认登录状态，请检查网络。已保存的会话不会因此删除。
              </Text>
              <Button
                label={session.isRefetching ? "正在重试…" : "重新连接"}
                disabled={session.isRefetching}
                onPress={() => {
                  void session.refetch();
                }}
              />
              <SignOutButton />
            </View>
          ) : (
            <View style={styles.card}>
              <Text style={styles.heading}>{title}</Text>
              <Text style={styles.body}>
                {mode === "verify"
                  ? `验证邮箱：${email.trim()}。请在邮件中完成验证，再回到应用。`
                  : "与网页版共用账号和衣橱，注册后需要验证邮箱。"}
              </Text>
              {mode !== "verify" && (
                <>
                  <Text style={styles.label}>邮箱</Text>
                  <TextInput
                    accessibilityLabel="邮箱"
                    style={styles.input}
                    value={email}
                    onChangeText={setEmail}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="email"
                    textContentType="username"
                    editable={!busy}
                  />
                </>
              )}
              {(mode === "login" || mode === "signup") && (
                <>
                  <Text style={styles.label}>
                    {mode === "signup" ? "密码（10–128 个字符）" : "密码"}
                  </Text>
                  <TextInput
                    accessibilityLabel="密码"
                    style={styles.input}
                    value={password}
                    onChangeText={setPassword}
                    secureTextEntry
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete={mode === "signup" ? "new-password" : "current-password"}
                    textContentType={mode === "signup" ? "newPassword" : "password"}
                    editable={!busy}
                    returnKeyType="go"
                    onSubmitEditing={() => {
                      void submit();
                    }}
                  />
                </>
              )}
              {error ? (
                <Text accessibilityRole="alert" style={styles.error}>
                  {error}
                </Text>
              ) : null}
              {message ? (
                <Text accessibilityLiveRegion="polite" style={styles.body}>
                  {message}
                </Text>
              ) : null}
              <Button
                variant="primary"
                label={busy ? "请稍候…" : action}
                disabled={busy || (mode === "verify" && resendSeconds > 0)}
                onPress={() => {
                  void submit();
                }}
              />
              {mode === "login" ? (
                <>
                  <Button label="进入演示" disabled={busy} onPress={() => void enterDemo()} />
                  <Text style={styles.body}>演示数据公开共享，每天北京时间04:00恢复。</Text>
                  <View
                    style={{
                      flexDirection: "row",
                      justifyContent: "space-between",
                      flexWrap: "wrap",
                    }}
                  >
                    <Button
                      variant="ghost"
                      label="注册账号"
                      disabled={busy}
                      onPress={() => switchMode("signup")}
                    />
                    <Button
                      variant="ghost"
                      label="忘记密码"
                      disabled={busy}
                      onPress={() => switchMode("forgot")}
                    />
                  </View>
                </>
              ) : (
                <Button
                  label={mode === "verify" ? "我已验证，去登录" : "返回登录"}
                  disabled={busy}
                  onPress={() => switchMode("login")}
                />
              )}
              {mode === "verify" && (
                <Button label="修改邮箱" disabled={busy} onPress={() => switchMode("signup")} />
              )}
            </View>
          )}
          {__DEV__ && <Text style={styles.body}>当前连接：{new URL(authConfig.baseURL).host}</Text>}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function SignOutButton() {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      disabled={busy}
      variant="ghost"
      label={busy ? "正在退出…" : "退出登录"}
      onPress={() => {
        if (busy) return;
        setBusy(true);
        // The official plugin removes local credentials before sending the revocation request.
        void endSession(authClient)
          .then((result) => {
            if (result === "local-only")
              Alert.alert(
                "本机已退出",
                "服务器会话撤销未确认。可在网页版重置密码，使旧会话全部失效。",
              );
            if (result === "unknown")
              Alert.alert(
                "未能确认退出结果",
                "无法确认本机凭据是否已清除，请重试退出。必要时可在网页版重置密码，使旧会话全部失效。",
              );
          })
          .finally(() => setBusy(false));
      }}
    />
  );
}
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: {
    flexGrow: 1,
    justifyContent: "center",
    padding: 20,
    gap: 20,
    width: "100%",
    maxWidth: 560,
    alignSelf: "center",
  },
  brand: { fontSize: 32, fontWeight: "900", color: colors.ink },
  wordmark: { fontSize: 19, color: colors.primary },
  title: { fontSize: 24, fontWeight: "800", color: colors.ink },
  card: {
    ...outline,
    backgroundColor: colors.white,
    padding: 20,
    gap: 16,
  },
  heading: { fontSize: 22, fontWeight: "800", color: colors.ink },
  body: { fontSize: 14, lineHeight: 22, color: colors.muted },
  label: { fontSize: 16, fontWeight: "600", color: colors.ink },
  input: {
    ...outline,
    borderRadius: 12,
    minHeight: 50,
    padding: 12,
    fontSize: 17,
    color: colors.ink,
    backgroundColor: colors.background,
  },
  error: { color: "#a12424", fontSize: 14, lineHeight: 22 },
});
