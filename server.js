const express = require('express');
const path = require('path');
const app = express();

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const CATEGORIES = {
  countries: {
    label: "Країни",
    icon: "🌍",
    items: [
      "Україна","Японія","Італія","Бразилія","Норвегія","Єгипет","Канада","Мексика",
      "Іспанія","Туреччина","Індія","Австралія","Франція","Греція","Марокко","Таїланд",
      "Аргентина","Ісландія","Кенія","Південна Корея"
    ]
  },
  locations: {
    label: "Локації",
    icon: "📍",
    items: [
      "Аеропорт","Лікарня","Весілля","Спортзал","Кінотеатр","Ресторан","Пляж",
      "Університет","Зоопарк","Концерт","Космічна станція","Готель",
      "Поліцейський відділок","Школа","Круїзний лайнер","Подкаст-студія",
      "Фермерський ринок","Офіс","Літній табір","Бібліотека"
    ]
  },
  professions: {
    label: "Професії",
    icon: "🧑‍⚖️",
    items: [
      "Хірург","Пілот","Вчитель","Детектив","Шеф-кухар","Архітектор","Журналіст",
      "Програміст","Ветеринар","Адвокат","Дизайнер","Психолог","Фотограф",
      "Бухгалтер","Стюардеса","Тренер","Бариста","Дипломат","Актор","Інженер"
    ]
  },
  movies: {
    label: "Фільми",
    icon: "🎬",
    items: [
      "Хрещений батько","Матриця","Титанік","Володар перснів","Бійцівський клуб",
      "Форрест Гамп","Інтерстеллар","Зоряні війни","Гаррі Поттер","Початок",
      "Касабланка","Той, хто біжить по лезу","Дюна","Парк Юрського періоду",
      "Список Шиндлера","Шрек","Аватар","Гладіатор","Велика втеча","Жахливі історії"
    ]
  },
  food: {
    label: "Їжа",
    icon: "🍕",
    items: [
      "Піца","Суші","Борщ","Тако","Лазанья","Хінкалі","Паста карбонара","Бургер",
      "Плов","Том ям","Хот-дог","Сирники","Вареники","Кесадилья","Фалафель",
      "Курка по-київськи","Деруни","Гаспачо","Рамен","Тірамісу"
    ]
  }
};

// In-memory room storage. Single Node process => state persists naturally.
const rooms = {};

function randomCode() {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += letters[Math.floor(Math.random() * letters.length)];
  }
  return code;
}

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function pickWord(categoryKeys, surpriseMode) {
  let keys = categoryKeys && categoryKeys.length ? categoryKeys : Object.keys(CATEGORIES);
  if (surpriseMode) {
    keys = Object.keys(CATEGORIES);
  }
  const catKey = keys[Math.floor(Math.random() * keys.length)];
  const cat = CATEGORIES[catKey];
  const item = cat.items[Math.floor(Math.random() * cat.items.length)];
  return { category: cat.label, categoryIcon: cat.icon, word: item };
}

function publicRoomView(room) {
  return {
    roomCode: room.roomCode,
    maxPlayers: room.maxPlayers,
    spyCount: room.spyCount,
    playersJoined: room.joined.length,
    playerNames: room.joined.map(p => p.name),
    started: room.started,
    startTime: room.startTime,
    roundSeconds: room.roundSeconds,
    word: room.word
  };
}

// Clean up old rooms periodically (older than 4 hours)
setInterval(() => {
  const now = Date.now();
  for (const code of Object.keys(rooms)) {
    if (now - rooms[code].createdAt > 4 * 60 * 60 * 1000) {
      delete rooms[code];
    }
  }
}, 30 * 60 * 1000);

app.post('/api/game', (req, res) => {
  const { action } = req.body;

  if (action === 'create') {
    const { players, spies, surpriseMode, categories, roundSeconds } = req.body;
    let roomCode;
    do { roomCode = randomCode(); } while (rooms[roomCode]);

    const wordInfo = pickWord(categories, surpriseMode);
    const spyCount = Math.min(Math.max(1, spies || 1), Math.max(1, (players || 5) - 1));

    const room = {
      roomCode,
      maxPlayers: players || 5,
      spyCount,
      surpriseMode: !!surpriseMode,
      categories: categories || [],
      roundSeconds: roundSeconds || 300,
      word: wordInfo,
      joined: [],
      spyAssignedCount: 0,
      createdAt: Date.now(),
      started: false,
      startTime: null
    };
    rooms[roomCode] = room;

    return res.json({ roomCode, room: publicRoomView(room) });
  }

  if (action === 'join') {
    const { roomCode, name } = req.body;
    const room = rooms[(roomCode || '').toUpperCase()];
    if (!room) {
      return res.status(404).json({ error: 'Кімнату не знайдено. Перевірте код.' });
    }
    if (room.joined.length >= room.maxPlayers) {
      return res.status(400).json({ error: 'Кімната заповнена.' });
    }

    const id = 'p_' + Math.random().toString(36).slice(2, 10);

    const remainingSlots = room.maxPlayers - room.joined.length;
    const remainingSpySlots = room.spyCount - room.spyAssignedCount;
    const isSpy = Math.random() < (remainingSpySlots / remainingSlots) && remainingSpySlots > 0;

    if (isSpy) room.spyAssignedCount++;

    room.joined.push({ id, name: name || `Гравець ${room.joined.length + 1}`, isSpy });

    if (room.joined.length >= room.maxPlayers && !room.started) {
      room.started = true;
      room.startTime = Date.now();
    }

    const playerData = isSpy
      ? { role: 'spy' }
      : { role: 'civilian', category: room.word.category, categoryIcon: room.word.categoryIcon, word: room.word.word };

    return res.json({
      playerId: id,
      ...playerData,
      roundSeconds: room.roundSeconds,
      started: room.started,
      startTime: room.startTime,
      playersJoined: room.joined.length,
      maxPlayers: room.maxPlayers
    });
  }

  if (action === 'status') {
    const { roomCode } = req.body;
    const room = rooms[(roomCode || '').toUpperCase()];
    if (!room) {
      return res.status(404).json({ error: 'Кімнату не знайдено.' });
    }
    return res.json({ room: publicRoomView(room) });
  }

  if (action === 'reveal') {
    const { roomCode } = req.body;
    const room = rooms[(roomCode || '').toUpperCase()];
    if (!room) {
      return res.status(404).json({ error: 'Кімнату не знайдено.' });
    }
    return res.json({
      word: room.word,
      spies: room.joined.filter(p => p.isSpy).map(p => p.name),
      allPlayers: room.joined.map(p => ({ name: p.name, isSpy: p.isSpy }))
    });
  }

  return res.status(400).json({ error: 'Невідома дія.' });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
