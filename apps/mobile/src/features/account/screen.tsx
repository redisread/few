import { profileSchema } from "@palette/api/profile";
import { profileReplySchema } from "@palette/api/responses";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Alert, Text } from "react-native";
import { Button } from "../../components/ui/button";
import { Card, Field, Page, Section, SettingsRow, ui } from "../../components/ui/layout";
import { useOperation } from "../../data/use-operation";
import { authClient } from "../auth/client";
import { SignOutButton } from "../auth/session-gate";
import { useWardrobeAccess } from "../wardrobe/access";
export default function Account() {
  const session = authClient.useSession();
  const { api } = useWardrobeAccess();
  const op = useOperation();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(session.data?.user.name ?? "");
  useEffect(() => setName(session.data?.user.name ?? ""), [session.data?.user.name]);
  const demo = session.data?.user.email === "palette-test@palette.jiahongw.com";
  return (
    <Page>
      <Card>
        <Text accessibilityRole="header" style={ui.text}>
          账号资料
        </Text>
        <Text style={ui.title}>{session.data?.user.name || "我的衣谱"}</Text>
        <Text style={ui.muted}>{session.data?.user.email}</Text>
        <Text style={ui.muted}>邮箱已验证 · 与网页版共用账号与数据</Text>
        {demo ? (
          <Text style={ui.muted}>
            公开演示账号：访客共用数据，每天北京时间04:00重置。账号资料不可修改。
          </Text>
        ) : (
          <Section
            title="编辑个人资料"
            expanded={editing}
            onToggle={() => setEditing((value) => !value)}
          >
            <Field
              label="显示名称"
              value={name}
              onChangeText={setName}
              maxLength={100}
              editable={!op.busy}
            />
            <Button
              variant="primary"
              label={op.busy ? "保存中…" : "保存资料"}
              disabled={op.busy}
              onPress={() => {
                const parsed = profileSchema.safeParse({ name });
                if (!parsed.success) {
                  Alert.alert("检查名称", parsed.error.issues[0]?.message);
                  return;
                }
                void op.run(async (signal) => {
                  await api.request("/api/auth/update-user", profileReplySchema, {
                    method: "POST",
                    body: parsed.data,
                    signal,
                  });
                  await session.refetch();
                  Alert.alert("已保存", "显示名称已更新。");
                });
              }}
            />
          </Section>
        )}
      </Card>
      <Card>
        <Text accessibilityRole="header" style={ui.text}>
          衣橱管理
        </Text>
        <SettingsRow
          label="回收站"
          detail="查看与恢复已删除的内容"
          onPress={() => router.push("/trash")}
        />
        <SettingsRow
          label="清理历史"
          detail="查看衣物去向与恢复记录"
          onPress={() => router.push("/clearances")}
        />
      </Card>
      <Card>
        <Text accessibilityRole="header" style={ui.text}>
          应用信息
        </Text>
        <Text style={ui.muted}>
          留下喜欢，穿得自在。衣物与穿搭默认私密；移动端需要联网，保存后与Web同步。
        </Text>
        <Text style={ui.muted}>忘记密码可退出后在登录页申请重置邮件。</Text>
      </Card>
      {!!op.error && <Text style={ui.error}>{op.error}</Text>}
      <SignOutButton />
    </Page>
  );
}
