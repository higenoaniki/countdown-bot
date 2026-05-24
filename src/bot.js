//require('dotenv').config();

const {
  Client,
  GatewayIntentBits,
  SlashCommandBuilder,
  Routes,
  REST,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  Events
} = require('discord.js');

const {
  joinVoiceChannel,
  createAudioPlayer,
  createAudioResource,
  AudioPlayerStatus,
  entersState,
  VoiceConnectionStatus
} = require('@discordjs/voice');

const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildVoiceStates
  ]
});

let state = {
  running: false,
  player: null,
  connection: null
};

client.once('clientReady', () => {
  console.log(`ログイン: ${client.user.tag}`);
});


// ========================
// Slashコマンド登録
// ========================
const commands = [
  new SlashCommandBuilder()
    .setName('countdown')
    .setDescription('カウントダウン開始')
    .addIntegerOption(o =>
      o.setName('march').setDescription('行軍時間').setRequired(true))
    .addIntegerOption(o =>
      o.setName('rally').setDescription('集結時間').setRequired(true)),

  new SlashCommandBuilder()
    .setName('stop')
    .setDescription('停止')
];

const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_TOKEN);

(async () => {
  await rest.put(
    Routes.applicationGuildCommands(process.env.CLIENT_ID, process.env.GUILD_ID),
    { body: commands }
  );
})();


// ========================
// Interaction処理
// ========================
client.on(Events.InteractionCreate, async interaction => {

  if (interaction.isChatInputCommand()) {

    if (interaction.commandName === 'countdown') {

      if (!interaction.member.roles.cache.has(process.env.COMMANDER_ROLE_ID)) {
        return interaction.reply({ content: '権限なし', ephemeral: true });
      }

      if (state.running) {
        return interaction.reply('すでに実行中');
      }

      const march = interaction.options.getInteger('march');
      const rally = interaction.options.getInteger('rally');
      const total = march + rally;

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId(`start_${total}`)
          .setLabel('▶開始')
          .setStyle(ButtonStyle.Success),
        new ButtonBuilder()
          .setCustomId('cancel')
          .setLabel('キャンセル')
          .setStyle(ButtonStyle.Secondary)
      );

      return interaction.reply({
        content: `行軍:${march} / 集結:${rally} / 合計:${total}`,
        components: [row]
      });
    }

    if (interaction.commandName === 'stop') {
      state.running = false;
      if (state.player) state.player.stop();
      return interaction.reply('停止しました');
    }
  }


  if (interaction.isButton()) {

    if (interaction.customId.startsWith('start_')) {

      if (state.running) {
        return interaction.reply({ content: 'すでに実行中', ephemeral: true });
      }

      const total = parseInt(interaction.customId.split('_')[1]);

      const channel = interaction.member.voice.channel;
      if (!channel) {
        return interaction.reply('VCに入って');
      }

      // ===== VC接続 =====
state.connection = joinVoiceChannel({
  channelId: channel.id,
  guildId: channel.guild.id,
  adapterCreator: channel.guild.voiceAdapterCreator,
  selfDeaf: false,
  selfMute: false
});
      try {
        await entersState(state.connection, VoiceConnectionStatus.Ready, 5000);
        console.log('VC接続OK');
      } catch (e) {
        console.error('VC接続失敗', e);
        return interaction.reply('VC接続失敗');
      }

      state.player = createAudioPlayer();

      state.player.on('error', e => {
        console.error('再生エラー', e);
      });

      state.connection.subscribe(state.player);

      state.running = true;

      await interaction.update({ content: `開始: ${total}`, components: [] });

      countdown(total, interaction.channel);
    }

    if (interaction.customId === 'cancel') {
      return interaction.update({ content: 'キャンセル', components: [] });
    }
  }

});


// ========================
// カウントダウン
// ========================
async function countdown(total, textChannel) {

  try {
    for (let i = total; i >= 0; i--) {

      if (!state.running) break;

      await playVoice(i);
      await sleep(700);
    }

    await textChannel.send('終了');

  } catch (err) {
    console.error(err);

  } finally {
    state.running = false;
  }
}


// ========================
// 音声再生（FFmpeg確定版）
// ========================
function playVoice(num) {

  return new Promise((resolve) => {

    const file = path.join(__dirname, '..', 'audio_fast', `${num}.mp3`);

    console.log(`再生試行: ${file}`);

    if (!fs.existsSync(file)) {
      console.log('音声なし');
      return resolve();
    }

    const ffmpeg = spawn('ffmpeg', [
      '-i', file,
      '-f', 's16le',
      '-ar', '48000',
      '-ac', '2',
      'pipe:1'
    ]);

    const resource = createAudioResource(ffmpeg.stdout);

    state.player.play(resource);

    state.player.once(AudioPlayerStatus.Idle, () => {
      console.log(`再生終了: ${num}`);
      resolve();
    });

  });
}


// ========================
function sleep(ms) {
  return new Promise(res => setTimeout(res, ms));
}


// ========================
client.login(process.env.DISCORD_TOKEN);
