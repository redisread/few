export function sceneNameKey(name: string) {
  return name.normalize("NFKC").trim().toLocaleLowerCase("en-US");
}
