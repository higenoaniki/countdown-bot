const googleTTS = require('google-tts-api');
const fs = require('fs');
const axios = require('axios');
const path = require('path');

const outputDir = path.join(__dirname, 'audio');

if (!fs.existsSync(outputDir)) {
  fs.mkdirSync(outputDir);
}

// 数字を日本語に変換（自然な読み）
function numberToJapanese(num) {
  const nums = [
    'ゼロ','いち','に','さん','よん','ご','ろく','なな','はち','きゅう'
  ];

  if (num < 10) return nums[num];

  if (num < 20) {
    return 'じゅう' + (num === 10 ? '' : nums[num - 10]);
  }

  if (num < 100) {
    const tens = Math.floor(num / 10);
    const ones = num % 10;

    const tensPart = (tens === 1)
      ? 'じゅう'
      : nums[tens] + 'じゅう';

    return tensPart + (ones === 0 ? '' : nums[ones]);
  }

  if (num <= 120) {
    const rest = num % 100;

    // ★ここが修正ポイント（いちを消す）
    const hundredPart = 'ひゃく';

    return hundredPart + (rest === 0 ? '' : numberToJapanese(rest));
  }

  return String(num);
}

async function generate() {

  for (let i = 120; i >= 0; i--) {

    const text = numberToJapanese(i);

    const url = googleTTS.getAudioUrl(text, {
      lang: 'ja',
      slow: false,
      host: 'https://translate.google.com',
    });

    const filePath = path.join(outputDir, `${i}.mp3`);

    try {
      const response = await axios({
        url,
        method: 'GET',
        responseType: 'stream',
      });

      const writer = fs.createWriteStream(filePath);

      response.data.pipe(writer);

      await new Promise((resolve) => writer.on('finish', resolve));

      console.log(`生成完了: ${i} → ${text}`);

      await new Promise(r => setTimeout(r, 200));

    } catch (err) {
      console.error(`失敗: ${i}`, err.message);
    }
  }

  console.log('全部完了');
}

generate();
