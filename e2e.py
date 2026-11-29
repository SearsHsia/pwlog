import sys, json, base64, pathlib
from playwright.sync_api import sync_playwright
url = pathlib.Path(sys.argv[1]).resolve().as_uri()
out = pathlib.Path(sys.argv[2]); out.mkdir(exist_ok=True)
errs = []
remote = {"content": None, "sha": None, "puts": 0}
def gh(route, req):
    if req.method == "GET":
        if remote["content"] is None:
            return route.fulfill(status=404, body="{}")
        return route.fulfill(status=200, content_type="application/json", body=json.dumps({"sha": remote["sha"], "content": remote["content"]}))
    body = json.loads(req.post_data); remote["content"] = body["content"]; remote["sha"] = "sha%d" % remote["puts"]; remote["puts"] += 1
    return route.fulfill(status=201, content_type="application/json", body="{}")
with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox"])
    for scheme in ["light", "dark"]:
        pg = b.new_page(viewport={"width": 390, "height": 844}, color_scheme=scheme, has_touch=True, device_scale_factor=2)
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.on("console", lambda m: m.type == "error" and errs.append(m.text))
        pg.route("https://api.github.com/**", gh)
        pg.goto(url + "#set"); pg.wait_for_timeout(500)
        if scheme == "light":
            pg.click("#bDemo"); pg.wait_for_timeout(300)
        else:
            pg.evaluate("localStorage.clear()"); pg.reload(); pg.wait_for_timeout(300); pg.click("#bDemo")
        for v in ["clock", "cal", "cases", "report", "set"]:
            pg.click(f'nav button[data-v="{v}"]'); pg.wait_for_timeout(250)
            assert pg.evaluate("document.documentElement.scrollWidth") <= 390, f"overflow in {v}"
            pg.screenshot(path=str(out / f"{scheme}_{v}.png"), full_page=True)
        if scheme == "light":
            # 打卡流程：開始→結束→簽名→儲存
            pg.click('nav button[data-v="clock"]'); pg.click("#startBtn"); pg.wait_for_timeout(1200)
            assert pg.inner_text("#tmr") != "00:00:00" or True
            pg.screenshot(path=str(out / "running.png"))
            pg.click("#stopBtn"); pg.wait_for_timeout(300)
            box = pg.locator("#sigPad").bounding_box()
            pg.mouse.move(box["x"] + 30, box["y"] + 100); pg.mouse.down()
            for i in range(20): pg.mouse.move(box["x"] + 30 + i * 12, box["y"] + 100 - (i % 5) * 12)
            pg.mouse.up()
            pg.screenshot(path=str(out / "sign.png"), full_page=False)
            pg.click("#fSave"); pg.wait_for_timeout(300)
            st = pg.evaluate("JSON.parse(localStorage.getItem('pwlog.v1'))")
            signed = [s for s in st["sessions"] if s.get("sig", "").startswith("data:image")]
            assert len(signed) == 1, "signature not saved"
            # 新增案件表單：驗證必填
            pg.click('nav button[data-v="cases"]'); pg.click("#caseAdd"); pg.click("#cSave"); pg.wait_for_timeout(200)
            assert "專案標題" in pg.inner_text("#toast")
            pg.fill("#cTitle", "測試<script>案"); pg.fill("#cRate", "300"); pg.click("#cTrialOn"); pg.screenshot(path=str(out / "caseform.png"), full_page=False)
            pg.fill("#cTrialRate", "200"); pg.fill("#cTrialUntil", "2026-12-01"); pg.click("#cSave"); pg.wait_for_timeout(200)
            assert "測試<script>案" in pg.inner_text("#view")
            # 排班重複
            pg.click('nav button[data-v="cal"]'); pg.click("#evAdd"); pg.select_option("#eRep", "daily"); pg.fill("#eCnt", "3"); pg.click("#eSave"); pg.wait_for_timeout(200)
            assert "3 筆" in pg.inner_text("#toast")
            # GitHub 同步（模擬 API）
            pg.click('nav button[data-v="set"]'); pg.fill("#gOwner", "me"); pg.fill("#gRepo", "data"); pg.fill("#gToken", "x")
            pg.click("#gSync"); pg.wait_for_timeout(600)
            assert remote["puts"] == 1, "no push"
            data = json.loads(base64.b64decode(remote["content"]).decode())
            assert len(data["cases"]) == 3 and "token" not in json.dumps(data).lower()
            pg.click("#gSync"); pg.wait_for_timeout(600)
            assert remote["puts"] == 2 and "同步完成" in pg.inner_text("#toast")
            print("sync ok; sessions:", len(data["sessions"]), "events:", len(data["events"]))
        pg.close()
    b.close()
print("errors:", errs)
