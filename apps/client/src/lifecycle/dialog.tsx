import { Scroll, View } from "nsh";
import { Dialog } from "nsh/base";

export function LifecycleDialog(props: {
  title: string;
  busy?: boolean;
  onClose: () => void;
  children: Parameters<typeof Dialog>[0]["children"];
}) {
  return (
    <Dialog
      open
      animation="none"
      presentation="pageSheet"
      class="flex-1 bg-[#F6F5EE]"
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
