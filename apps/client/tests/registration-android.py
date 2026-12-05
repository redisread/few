"""Exercise registration on the dedicated local Android emulator with synthetic accounts."""
import json
import re
import subprocess
import sys
import time
from pathlib import Path
from xml.etree import ElementTree

adb, serial, fixture = sys.argv[1:]
if not re.fullmatch(r"emulator-[0-9]+", serial):
    raise ValueError("Use a dedicated emulator")
accounts = json.loads(Path(fixture).read_text())
if not (
    accounts.get("registration") is True
    and re.fullmatch(r"registration-new-[a-f0-9]{8}@example\.com", accounts["first"])
    and re.fullmatch(r"registration-existing-[a-f0-9]{8}@example\.com", accounts["second"])
    and accounts["password"] == "local-nsh-smoke-password"
):
    raise ValueError("Use a synthetic registration fixture")
package = "com.jiahongw.palette.nsh.dev"
dump = "/sdcard/palette-registration-test.xml"


def shell(*args):
    return subprocess.check_output([adb, "-s", serial, "shell", *args], text=True)


def nodes():
    shell("uiautomator", "dump", dump)
    return list(ElementTree.fromstring(shell("cat", dump)).iter("node"))


def find(label, timeout=20):
    end = time.monotonic() + timeout
    while time.monotonic() < end:
        for node in nodes():
            if label in (node.get("text"), node.get("content-desc")):
                return node
    raise AssertionError(f"Missing UI element: {label}")


def tap(node):
    x1, y1, x2, y2 = map(int, re.findall(r"\d+", node.attrib["bounds"]))
    shell("input", "tap", str((x1 + x2) // 2), str((y1 + y2) // 2))


def press(label):
    tap(find(label))


def fill_credentials(address):
    inputs = [node for node in nodes() if node.get("class") == "android.widget.EditText"]
    assert len(inputs) == 2
    for field, value in zip(inputs, (address, accounts["password"])):
        tap(field)
        shell("input", "keycombination", "113", "29")
        shell("input", "keyevent", "67")
        shell("input", "text", value)
    shell("input", "keyevent", "66")


fixture_helper = str(Path(__file__).with_name("registration-native.mjs"))
subprocess.run(["node", fixture_helper, "check", fixture], check=True)
shell("am", "force-stop", package)
shell("am", "start", "-n", f"{package}/com.jiahongw.palette.dev.PaletteActivity")
deadline = time.monotonic() + 25
while time.monotonic() < deadline:
    screen = nodes()
    if any(node.get("content-desc") == "我的" for node in screen):
        press("我的")
        press("退出登录")
        break
    if any(node.get("text") == "登录衣橱" for node in screen):
        break
find("登录衣橱")
press("注册账号")
find("注册衣谱")
fill_credentials(accounts["first"])
find("验证邮箱")
press("返回登录")
fill_credentials(accounts["first"])
find("请先验证邮箱，再返回衣谱登录。")
press("重新发送验证邮件")
find("如果这个邮箱需要验证，请打开收件箱或垃圾邮件中的验证链接，然后返回衣谱登录。")
subprocess.run(
    ["node", fixture_helper, "verify", fixture],
    check=True,
)
press("返回登录")
fill_credentials(accounts["first"])
find("衣橱暂无衣物")
press("我的")
find(f'登录邮箱：{accounts["first"]}')
press("退出登录")
fill_credentials(accounts["second"])
find("衣橱暂无衣物")
press("我的")
press("退出登录")
find("登录衣橱")
shell("rm", dump)
print("Android 注册、验证前拒绝、重发、验证后空衣橱和既有账号登录通过")
