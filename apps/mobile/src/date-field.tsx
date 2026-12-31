import { signal, Text, View, type ViewRef } from "nsh";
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
  inputRef?: (input: ViewRef) => void;
  error?: string;
}) {
  const focused = signal(false);
  const displayValue = () => formatCalendarDate(props.value) || props.placeholder || "选择日期";
  const hasValue = () => Boolean(formatCalendarDate(props.value));
  const triggerLabel = () =>
    `${props.accessibilityLabel ?? props.label}${hasValue() ? `，${displayValue()}` : ""}`;

  return (
    <View class="gap-2">
      <Text class="font-medium text-[#1a1d1f]">{props.label}</Text>
      <DatePicker
        value={hasValue() ? props.value : null}
        disabled={props.disabled}
        accessibilityLabel={triggerLabel()}
        cleanable={props.clearable}
        presentation="auto"
        popupClass="rounded-t-[24px] border border-[#e4e8e4] bg-[#fafbf9] p-4 shadow-[0_-8px_28px_rgba(26,29,31,0.12)]"
        popupStyle={{
          backgroundColor: "#fafbf9",
          borderColor: "#1a1d1f",
          borderRadius: 20,
          borderWidth: 2,
          padding: 16,
        }}
        backdropClass="bg-[#1a1d1f]/50"
        backdropStyle={{ backgroundColor: "rgba(26, 29, 31, 0.5)" }}
        clearButton={
          <View
            testID={props.testID ? `${props.testID}-clear` : undefined}
            class="min-h-11 min-w-11 self-end items-center justify-center rounded-full border border-[#128a76] px-3"
          >
            <Text class="text-[#128a76] underline">清除</Text>
          </View>
        }
        clearButtonClass="self-end"
        clearButtonAccessibilityLabel={`清除${props.label}`}
        dateFormat="%Y年%m月%d日"
        firstDayOfWeek={1}
        previousAccessibilityLabel="上个月"
        nextAccessibilityLabel="下个月"
        calendarClass="gap-2 p-1"
        headerClass="items-center justify-between gap-2"
        bodyClass="gap-1"
        rowClass="flex-row items-center justify-between"
        itemClass="min-h-11 min-w-11 items-center justify-center rounded-lg"
        itemStyle={{ color: "#1a1d1f" }}
        renderItem={calendarItem}
        trigger={
          <View
            ref={props.inputRef}
            role="button"
            testID={props.testID}
            accessibilityLabel={triggerLabel()}
            accessibilityState={{
              disabled: props.disabled ?? false,
              invalid: Boolean(props.error),
            }}
            class="min-h-12 flex-row items-center justify-between rounded-[10px] border-2 bg-[#fafbf9] px-3"
            onFocus={() => focused.set(true)}
            onBlur={() => focused.set(false)}
            style={{
              borderColor: focused()
                ? props.error
                  ? "#b4402f"
                  : "#128a76"
                : props.error
                  ? "#b4402f"
                  : "#1a1d1f",
              opacity: props.disabled ? 0.5 : 1,
            }}
          >
            <Text class={hasValue() ? "text-base text-[#1a1d1f]" : "text-base text-[#697277]"}>
              {displayValue()}
            </Text>
          </View>
        }
        onChange={(event) => {
          const value = typeof event.value === "string" ? event.value.slice(0, 10) : "";
          props.onChange(isCalendarDate(value) ? value : "");
        }}
      />
      {props.error ? (
        <Text role="alert" class="text-sm text-[#a43125]">
          {props.error}
        </Text>
      ) : null}
    </View>
  );
}
