import { Text, View } from "react-native";
import { Button } from "./button";
import { ui } from "./layout";
export function Pager({
  cursors,
  next,
  onChange,
  busy,
}: {
  cursors: (string | null)[];
  next: string | null;
  onChange: (v: (string | null)[]) => void;
  busy: boolean;
}) {
  return (
    <View style={{ gap: 10 }}>
      <Text style={ui.muted}>第 {cursors.length} 页</Text>
      <View style={ui.row}>
        {cursors.length > 1 && (
          <Button label="上一页" disabled={busy} onPress={() => onChange(cursors.slice(0, -1))} />
        )}
        {next && (
          <Button label="下一页" disabled={busy} onPress={() => onChange([...cursors, next])} />
        )}
      </View>
    </View>
  );
}
export const cursorQuery = (cursors: (string | null)[]) =>
  cursors.at(-1) ? `&cursor=${encodeURIComponent(cursors.at(-1) ?? "")}` : "";
