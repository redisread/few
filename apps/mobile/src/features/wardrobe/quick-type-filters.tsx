import { type Category, categoryLabels, garmentTypes } from "@palette/api/garment-types";
import { ScrollView, StyleSheet, View } from "react-native";
import { Choice } from "../../components/ui/layout";
import type { TypeFilter } from "./type-filter-state";

const quickCategories: Category[] = [
  "top",
  "bottom",
  "onepiece",
  "shoes",
  "accessory",
  "underwear",
];

export function QuickTypeFilters({
  value,
  onCategory,
  onType,
}: {
  value: TypeFilter;
  onCategory: (category: string) => void;
  onType: (typeId: string) => void;
}) {
  return (
    <View style={styles.group}>
      <ScrollView
        horizontal
        accessibilityLabel="按部位筛选衣物"
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.row}
      >
        <Choice label="全部" selected={!value.category} onPress={() => onCategory("")} />
        {quickCategories.map((category) => (
          <Choice
            key={category}
            label={categoryLabels[category]}
            selected={value.category === category}
            onPress={() => onCategory(category)}
          />
        ))}
      </ScrollView>
      {value.category && (
        <ScrollView
          key={value.category}
          horizontal
          accessibilityLabel="按类型筛选衣物"
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.row}
        >
          <Choice label="全部类型" selected={!value.typeId} onPress={() => onType("")} />
          {garmentTypes
            .filter((type) => type.category === value.category)
            .map((type) => (
              <Choice
                key={type.id}
                label={type.name}
                selected={value.typeId === type.id}
                onPress={() => onType(type.id)}
              />
            ))}
        </ScrollView>
      )}
    </View>
  );
}
const styles = StyleSheet.create({
  group: { gap: 8 },
  row: { gap: 8, alignItems: "center", paddingVertical: 2 },
});
