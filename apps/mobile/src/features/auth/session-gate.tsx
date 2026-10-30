import { type ReactNode, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Linking,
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

export function SessionGate({ children }: { children: ReactNode }) {
  const session = authClient.useSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function login() {
    if (busy) return;
    if (!email.trim() || !password) {
      setError("请填写邮箱和密码");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = await authClient.signIn.email({ email: email.trim(), password });
      if (result.error) {
        setError(
          result.error.code === "INVALID_EMAIL"
            ? "邮箱格式不正确，请检查后重试"
            : result.error.code === "EMAIL_NOT_VERIFIED"
              ? "请先在邮箱中完成验证，再登录。验证邮件已尝试重新发送。"
              : result.error.status === 401
                ? "邮箱或密码不正确"
                : result.error.status === 429
                  ? "尝试次数太多，请稍后再试"
                  : "暂时无法登录，请检查网络后重试",
        );
      } else {
        setPassword("");
        await session.refetch();
      }
    } catch {
      setError("无法连接服务，请检查网络后重试");
    } finally {
      setBusy(false);
    }
  }
  async function openWeb(path: string) {
    try {
      await Linking.openURL(`${authConfig.baseURL}${path}`);
    } catch {
      setError("无法打开浏览器，请稍后重试");
    }
  }

  if (session.data?.user.emailVerified && !session.error) return children;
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
              <Text style={styles.heading}>登录你的衣橱</Text>
              <Text style={styles.body}>
                与网页版共用账号。还没有账号？先在网页注册并验证邮箱。
              </Text>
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
              <Text style={styles.label}>密码</Text>
              <TextInput
                accessibilityLabel="密码"
                style={styles.input}
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="current-password"
                textContentType="password"
                editable={!busy}
                returnKeyType="go"
                onSubmitEditing={() => {
                  void login();
                }}
              />
              {error ? (
                <Text accessibilityRole="alert" style={styles.error}>
                  {error}
                </Text>
              ) : null}
              <Button
                label={busy ? "正在登录…" : "登录"}
                disabled={busy}
                onPress={() => {
                  void login();
                }}
              />
              <Button
                label="在网页注册"
                onPress={() => {
                  void openWeb("/signup");
                }}
                disabled={busy}
              />
              <Button
                label="忘记密码"
                onPress={() => {
                  void openWeb("/forgot-password");
                }}
                disabled={busy}
              />
            </View>
          )}
          <Text style={styles.body}>当前连接：{new URL(authConfig.baseURL).host}</Text>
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
    padding: 24,
    gap: 24,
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
    boxShadow: "3px 3px 0px #1a1d1f",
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
