import { usePreventRemove } from "expo-router";
import { useState } from "react";
import { Alert } from "react-native";

/** Native back gestures and Android back must not discard a draft or interrupt a write. */
export function useFormExit(dirty: boolean, busy: boolean) {
  const [finished, setFinished] = useState(false);
  const disable = usePreventRemove(!finished && (dirty || busy), ({ repeat }) => {
    if (busy) {
      Alert.alert("正在处理", "请等待当前操作结束后再离开。");
      return;
    }
    Alert.alert("放弃本次修改？", "尚未保存的内容会丢失。", [
      { text: "继续编辑", style: "cancel" },
      {
        text: "放弃修改",
        style: "destructive",
        onPress: () => {
          setFinished(true);
          repeat();
        },
      },
    ]);
  });
  return (navigate: () => void) => {
    setFinished(true);
    disable();
    navigate();
  };
}
