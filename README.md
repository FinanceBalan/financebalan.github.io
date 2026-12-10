# Гроші — облік витрат, доходів і рахунків

Сайт + додаток на телефон (PWA): https://financebalan.github.io/

- **Рахунки** — де лежать гроші: Monobank, готівка, Bybit (USDT), долари… Баланс = початкова сума + операції.
- **Операції** — витрата / дохід / переказ між рахунками (з різною валютою — вказуєте, скільки прийшло). У полі суми можна писати `120+380`.
- **Категорії** — Жінка, Дитина, Аналізи й лікарі, Сервіси… Свої додаються в «Ще → Категорії».
- **Статистика** — кільце витрат за місяць, доходи, пів року доходи vs витрати. Валюти перераховуються в ₴ за курсом НБУ.
- **Експорт** — CSV для Excel / Google Таблиць і резервна копія JSON.

Файли: `index.html`, `app.js`, `style.css`, `config.js` (конфіг Firebase), `sw.js` (офлайн), `firestore.rules` (доступ до даних).

## Синхронізація телефон ↔ компʼютер (один раз, ~5 хв)

Поки `config.js` порожній, записи зберігаються лише на пристрої. Щоб підключити:

1. https://console.firebase.google.com → **Add project** → назва `groshi` → Google Analytics вимкнути → Create.
2. На головній проєкту значок **`</>`** (Web) → назва `groshi` → Register. Скопіюйте обʼєкт `firebaseConfig` і вставте в `config.js`:
   ```js
   window.FB_CONFIG = { apiKey: "...", authDomain: "...", projectId: "...", storageBucket: "...", messagingSenderId: "...", appId: "..." };
   ```
   (Ці ключі не секретні — дані захищають правила з кроку 4.)
3. **Build → Authentication → Get started → Email/Password → Enable → Save.**
   Потім **Settings → Authorized domains → Add domain → `financebalan.github.io`**.
4. **Build → Firestore Database → Create database** → регіон `eur3 (europe-west)` → Production mode.
   Вкладка **Rules** → вставте вміст `firestore.rules` → **Publish**.
5. Відкрийте сайт → «Створити акаунт» (email + пароль). Усе, що було записано на цьому пристрої до входу, перенесеться автоматично.
6. Щоб ніхто чужий не міг зареєструватись: **Authentication → Settings → User actions → зніміть «Enable create (sign-up)»**.
   (Навіть без цього чужий акаунт бачив би лише власні порожні записи — правила не пускають до ваших.)

На іншому пристрої просто входите тим самим email і паролем.

## Встановити як додаток

- **iPhone:** Safari → «Поділитися» → «На екран „Додому“».
- **Android:** Chrome → ⋮ → «Встановити додаток».
- **Компʼютер:** Chrome / Edge → значок ⊕ в адресному рядку.

Після змін у файлах збільшуйте `?v=` у `index.html` і `CACHE` у `sw.js`, щоб телефон підхопив нову версію.
