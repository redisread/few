import { signal, Text, View } from "nsh";
import { DatePicker } from "nsh/base";
import { formatCalendarDate, isCalendarDate } from "./date-format.ts";

const weekdayLabels = ["日", "一", "二", "三", "四", "五", "六"];

function calendarItem(
  entry: Parameters<NonNullable<Parameters<typeof DatePicker>[0]["renderItem"]>>[0],
) {
  switch (entry.kind) {
    case "previous":
      return <Text>‹</Text>;
    case "next":
      return <Text>›</Text>;
    case "monthToggle":
      return (
        <Text>
          {entry.year}年{entry.value}月
        </Text>
      );
    case "yearToggle":
      return <Text>{entry.value}年</Text>;
    case "weekday":
      return <Text>{weekdayLabels[entry.value] ?? ""}</Text>;
    case "month":
      return <Text>{entry.value}月</Text>;
    case "year":
      return <Text>{entry.value}年</Text>;
    case "day":
      return <Text>{entry.value}</Text>;
  }
}

export function DateField(props: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  clearable?: boolean;
  placeholder?: string;
  testID?: string;
  accessibilityLabel?: string;
}) {
  const focused = signal(false);
  const triggerLabel = props.accessibilityLabel ?? props.label;
  const displayValue = () => formatCalendarDate(props.value) || props.placeholder || "选择日期";
  const hasValue = () => Boolean(formatCalendarDate(props.value));

  return (
    <View class="gap-2">
      <Text class="font-medium text-[#1a1d1f]">{props.label}</Text>
      <DatePicker
        value={hasValue() ? props.value : null}
        disabled={props.disabled}
        accessibilityLabel={triggerLabel}
        cleanable={props.clearable}
        clearButton={
          <View class="min-h-11 min-w-11 items-center justify-center">
            <Text>清除</Text>
          </View>
        }
        clearButtonAccessibilityLabel={`清除${props.label}`}
        dateFormat="%Y年%m月%d日"
        firstDayOfWeek={1}
        previousAccessibilityLabel="上个月"
        nextAccessibilityLabel="下个月"
        calendarClass="gap-2 p-3"
        headerClass="items-center justify-between gap-2"
        bodyClass="gap-1"
        rowClass="flex-row items-center justify-between gap-1"
        itemClass="min-h-10 min-w-10 items-center justify-center rounded-lg"
        itemStyle={{ color: "#1a1d1f" }}
        renderItem={calendarItem}
        trigger={
          <View
            role="button"
            testID={props.testID}
            accessibilityLabel={triggerLabel}
            accessibilityState={{ disabled: props.disabled ?? false }}
            class="min-h-12 flex-row items-center justify-between rounded-[10px] border-2 bg-[#fafbf9] px-3"
            onFocus={() => focused.set(true)}
            onBlur={() => focused.set(false)}
            style={{
              borderColor: focused() ? "#128a76" : "#1a1d1f",
              opacity: props.disabled ? 0.5 : 1,
            }}
          >
            <Text class={hasValue() ? "text-base text-[#1a1d1f]" : "text-base text-[#697277]"}>
              {displayValue()}
            </Text>
            <Text class="text-[#454d52]">▾</Text>
          </View>
        }
        onChange={(event) => {
          const value = typeof event.value === "string" ? event.value.slice(0, 10) : "";
          props.onChange(isCalendarDate(value) ? value : "");
        }}
      />
    </View>
  );
}
