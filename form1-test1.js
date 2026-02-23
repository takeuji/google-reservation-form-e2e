const puppeteer = require('puppeteer'); // v23.0.0 or later
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

const formURL = '[追記]';
const guests = [
    {
        name: "",
        nameKana: "",
        age: 99,
        congregation: "",
        postalCode: "",
        address: "",
        phone: "",
        email: ""
    }
];

(async () => {
    const browser = await puppeteer.launch({
        headless: false,  // ブラウザウィンドウを表示
        slowMo: 50,       // 各操作を 80ms 遅延させて見える化
        args: [
            '--start-maximized',
            '--no-sandbox',
            '--disable-setuid-sandbox'
        ]
    });
    const page = await browser.newPage();
    const timeout = 5000;
    page.setDefaultTimeout(timeout);
    
    
    let selectedRoomType = "";
    const selectedGuest = guests[Math.floor(Math.random() * guests.length)];
    console.log(`👤 選択されたゲスト: ${selectedGuest.name} (${selectedGuest.congregation})`);

    {
        const targetPage = page;
        //await targetPage.setViewport({
        //    width: 1793,
        //    height: 322
        //})
    }
    {
        const targetPage = page;
        await targetPage.goto(formURL);
    }
    {
        const targetPage = page;
        
        // 部屋タイプのラジオボタンからランダムに選択
        selectedRoomType = await selectRandomRadio(page);
        console.log('選択された部屋タイプ:', selectedRoomType);
        
        await clickNext(page);
    }
    {
        const targetPage = page;
        
        // 宿泊期間を選択
        await selectRandomCheckboxesSimple(page);
        
        await selectDropdown(page, `予約したい${selectedRoomType}の数`, '1');
        await selectDropdown(page, '一部屋あたりの宿泊人数：大人', '1');
        try {
            await selectRadio(page, '予約者情報へ進む');
        } catch (e) {
            // 最後の特別和室では、選択肢は表示されない
        }
        await clickNext(page);
    }
    {
        const targetPage = page;
        
        await selectAgreementCheckbox(
            targetPage, 
            '個人情報の取扱いに関する方針について理解し、同意します。'
        );
        await sleep(300);

        await fillFormField(page, '会衆名 必須の質問', selectedGuest.congregation);
        await fillFormField(page, '予約者　 氏名 必須の質問', selectedGuest.name);
        await fillFormField(page, '予約者　 氏名（カナ） 必須の質問', selectedGuest.nameKana);
        await fillFormField(page, '年齢', selectedGuest.age);
        await fillFormField(page, '郵便番号 必須の質問', selectedGuest.postalCode);
        await fillFormField(page, '住所 必須の質問', selectedGuest.address);
        await fillFormField(page, '携帯電話の番号 必須の質問', selectedGuest.phone);
        await fillFormField(page, 'メールアドレス', selectedGuest.email);
        if (Math.random() < 0.5) {
            await fillFormField(page, '添い寝の情報', '[追記]');
        } else {
            console.log('🎲 添い寝の情報をスキップ（50% 確率）');
        }
    }
    {
        const targetPage = page;
        
        await sleep(300);
        await selectAgreementCheckbox(
            targetPage, 
            '確認しました。'
        );
        await sleep(400);
        await selectAgreementCheckbox(
            targetPage, 
            '回答内容と注意事項を確認しました。'
        );
        await sleep(300);
        
        await clickNext(page);
    }

    await browser.close();

})().catch(err => {
    console.error(err);
    process.exit(1);
});

// ドロップダウン選択用ヘルパー
async function selectDropdown(page, label, value) {
    // ドロップダウンを開く
    const dropdown = await page.waitForSelector(
        `::-p-xpath(//div[contains(.,"${label}")]//div[@role="listbox"])`
    );
    await dropdown.click();
    await sleep(300);
    
    // オプションを選択
    await page.click(`::-p-xpath(//div[contains(.,"${label}")]//div[@role="option" and @data-value="${value}"])`);
    await sleep(200);
}

// ランダムラジオ選択ヘルパー（利用可能な中からランダムに選択）
async function selectRandomRadio(page, groupSelector = '', timeout = 10000) {
    // ラジオボタンのグループを特定（指定があればその範囲内、なければ全体）
    const scope = groupSelector ? `${groupSelector} ` : '';
    const radioSelector = `${scope}div[role="radio"][aria-checked]`;
    
    // 利用可能なラジオボタンが存在するか待機
    await page.waitForSelector(radioSelector, { timeout });
    
    // 利用可能なラジオボタンのラベル一覧を取得（aria-disabled がないもの）
    const availableLabels = await page.evaluate((selector) => {
        const radios = document.querySelectorAll(selector);
        return Array.from(radios)
            .filter(radio => !radio.hasAttribute('aria-disabled'))
            .map(radio => radio.getAttribute('aria-label'))
            .filter(label => label !== null);
    }, radioSelector);
    
    if (availableLabels.length === 0) {
        throw new Error('選択可能なラジオボタンが見つかりませんでした');
    }
    
    // ランダムに1つ選択
    const selectedLabel = availableLabels[Math.floor(Math.random() * availableLabels.length)];
    
    // 既存の selectRadio 関数を流用して選択
    await selectRadio(page, selectedLabel, timeout);
    
    console.log(`🎲 ランダム選択完了: [${availableLabels.join(', ')}] から「${selectedLabel}」を選択`);
    
    return selectedLabel; // 選択結果を返す（必要に応じて利用）
}

// ラジオボタン選択ヘルパー（ラベルテキストで指定）
async function selectRadio(page, labelText, timeout = 10000) {
    await page.waitForSelector(`div[aria-label="${labelText}"][role="radio"]`, { timeout });
    await page.click(`div[aria-label="${labelText}"][role="radio"]`);
    await sleep(300);
    console.log(`✅ 「${labelText}」を選択`);
}

// ランダムチェックボックス選択ヘルパー（利用可能な中からランダムに1つ以上選択）
async function selectRandomCheckboxes(page, groupSelector = '', minSelect = 1, maxSelect = null, timeout = 10000) {
    // チェックボックスのグループを特定（指定があればその範囲内、なければ全体）
    const scope = groupSelector ? `${groupSelector} ` : '';
    const checkboxSelector = `${scope}div[role="checkbox"][aria-checked]`;
    
    // 利用可能なチェックボックスが存在するか待機
    await page.waitForSelector(checkboxSelector, { timeout });
    
    // 利用可能なチェックボックスのラベル一覧を取得（aria-disabled がないもの）
    const availableCheckboxes = await page.evaluate((selector) => {
        const checkboxes = document.querySelectorAll(selector);
        return Array.from(checkboxes)
            .filter(cb => !cb.hasAttribute('aria-disabled'))
            .map(cb => ({
                label: cb.getAttribute('aria-label'),
                value: cb.getAttribute('data-answer-value'),
                checked: cb.getAttribute('aria-checked') === 'true'
            }))
            .filter(cb => cb.label !== null);
    }, checkboxSelector);
    
    if (availableCheckboxes.length === 0) {
        throw new Error('選択可能なチェックボックスが見つかりませんでした');
    }
    
    // 最大選択数の決定（nullなら利用可能な個数すべてを上限に）
    const actualMaxSelect = maxSelect === null ? availableCheckboxes.length : Math.min(maxSelect, availableCheckboxes.length);
    
    // 最小選択数と最大選択数の調整
    if (minSelect > actualMaxSelect) {
        throw new Error(`最小選択数(${minSelect})が利用可能なチェックボックス数(${availableCheckboxes.length})を超えています`);
    }
    
    // 選択個数をランダムに決定（minSelect 〜 maxSelect の範囲）
    const selectCount = Math.floor(Math.random() * (actualMaxSelect - minSelect + 1)) + minSelect;
    
    // ランダムに選択するインデックスを生成（重複なし）
    const shuffled = availableCheckboxes
        .map((cb, index) => ({ ...cb, originalIndex: index }))
        .sort(() => Math.random() - 0.5);
    
    const selectedItems = shuffled.slice(0, selectCount);
    const selectedLabels = selectedItems.map(item => item.label);
    
    // 各チェックボックスを選択
    for (const label of selectedLabels) {
        await selectCheckbox(page, label, timeout);
    }
    
    console.log(`🎲 ランダム選択完了: [${availableCheckboxes.map(cb => cb.label).join(', ')}] から ${selectCount}個選択 [${selectedLabels.join(', ')}]`);
    
    return selectedItems;
}

// 簡易版：1つ以上ランダム選択（デフォルトは1〜3個）
async function selectRandomCheckboxesSimple(page, groupSelector = '', timeout = 10000) {
    return await selectRandomCheckboxes(page, groupSelector, 1, 3, timeout);
}

// チェックボックス選択ヘルパー（ラベルテキストで指定）
async function selectCheckbox(page, labelText, timeout = 10000) {
    await page.waitForSelector(`div[aria-label="${labelText}"][role="checkbox"]`, { timeout });
    await page.click(`div[aria-label="${labelText}"][role="checkbox"]`);
    await sleep(300);
    console.log(`✅ 「${labelText}」を${await page.evaluate((label) => {
        const cb = document.querySelector(`div[aria-label="${label}"][role="checkbox"]`);
        return cb?.getAttribute('aria-checked') === 'true' ? '選択' : '解除';
    }, labelText)}`);
}

// 同意チェックボックス/ラジオボタンを選択するヘルパー（文言指定・コードで状態設定）
async function selectAgreementCheckbox(page, labelText, timeout = 10000) {
    try {
        // Locatorで要素を検索
        const locator = puppeteer.Locator.race([
            page.locator(`::-p-text(${labelText})`),
            page.locator(`::-p-xpath(//*[contains(text(), "${labelText}")])`)
        ]).setTimeout(timeout);
        
        // 要素が見つかるまで待ってクリック
        await locator.wait();
        await locator.click();
        await sleep(300);
        
        console.log(`✅ 「${labelText}」をクリック`);
        
    } catch (error) {
        console.error(`❌ 「${labelText}」の選択に失敗: ${error.message}`);
        throw error;
    }
}

// ラベル文言で入力フィールドを検索して値を入力するヘルパー
async function fillFormField(page, labelText, value, timeout = 10000) {
    const targetPage = page;
    
    // 複数戦略で要素を検索（ID非依存）
    const locator = puppeteer.Locator.race([
        // 戦略1: ARIA ラベルで直接検索（最も理想的）
        targetPage.locator(`::-p-aria(${labelText}[role="textbox"])`),
        
        // 戦略2: ラベルテキストを含む要素の近くにある input を XPath で検索
        targetPage.locator(`::-p-xpath(//span[contains(text(), "${labelText}")]/ancestor::div[@jsname][1]//input[@role="textbox" or @type="text"])`),
        
        // 戦略3: ラベルと input が兄弟要素の場合
        targetPage.locator(`::-p-xpath(//label[contains(., "${labelText}")]//input | //span[contains(text(), "${labelText}")]/following::input[@role="textbox"][1])`),
        
        // 戦略4: プレースホルダーにラベルが含まれる場合
        targetPage.locator(`::-p-xpath(//input[@placeholder="${labelText}" or contains(@placeholder, "${labelText}")])`)
    ]).setTimeout(timeout);
    
    // 値を入力
    await locator.fill(value);
    await sleep(200);
    
    console.log(`✅ 「${labelText}」に「${value}」を入力`);
}

// 次へボタンクリック（言語非依存）
async function clickNext(page, timeout = 10000) {
    try {
        //await page.waitForSelector(
        //    `::-p-xpath(//div[@role="button"]//span[contains(text(), "次へ") or contains(text(), "Next")])`,
        //    { timeout }
        //);
        await page.click(`::-p-xpath(//div[@role="button"]//span[contains(text(), "次へ") or contains(text(), "Next")])`);
        await sleep(500);
        console.log('✅ 「次へ」をクリック');
    } catch (e) {
        await page.click(`::-p-xpath(//div[@role="button"]//span[contains(text(), "送信") or contains(text(), "Submit")])`);
        await sleep(500);
        console.log('✅ 「送信」をクリック');
    }
}
