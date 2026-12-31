import { Scroll, View } from "nsh";
import { Dialog } from "nsh/base";
import { isWeb } from "../platform.ts";

export function LifecycleDialog(props: {
  title: string;
  role?: "dialog";
  busy?: boolean;
  showMainNavigation?: boolean;
  onClose: () => void;
  children: Parameters<typeof Dialog>[0]["children"];
}) {
  return (
    <Dialog
      open
      role={props.role}
      animation="none"
      presentation="pageSheet"
      class={
        isWeb && props.showMainNavigation
          ? "mb-20 mt-14 w-full max-w-2xl flex-1 self-center rounded-t-[24px] border border-[#e4e8e4] bg-[#faf9f4] md:mb-4 md:mt-32"
          : "flex-1 bg-[#faf9f4]"
      }
      accessibilityLabel={props.title}
      closeOnBackdropPress={false}
      closeOnEscape={!props.busy}
      closeOnSwipe={!props.busy}
      onOpenChange={(event) => {
        if (!event.open && !props.busy) props.onClose();
      }}
    >
      <Scroll class="flex-1">
        <View class="w-full max-w-2xl self-center gap-4 px-4 pb-8 pt-[env(safe-area-inset-top)]">
          {props.children}
        </View>
      </Scroll>
    </Dialog>
  );
}
