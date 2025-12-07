const {
    Client,
    MessageActionRow,
    MessageButton,
    Modal,
    TextInputComponent,
    Permissions,
    MessageEmbed,
    MessageSelectMenu
} = require('discord.js');
const fs = require('fs');
const { Client: Client2 } = require('discord.js-selfbot-v13');
const { JsonDatabase } = require("wio.db");
const Database = new JsonDatabase({ databasePath: "DataBase.json" });

function getConfig() {
    delete require.cache[require.resolve('./config.js')];
    return require('./config.js');
}
function getSettings() {
    try {
        const rawData = fs.readFileSync('settings.json');
        return JSON.parse(rawData);
    } catch {
        return {};
    }
}
function getTicketCounter() {
    try {
        const rawData = fs.readFileSync('tickets.json');
        const savedData = JSON.parse(rawData);
        return savedData.ticketCounter || { count: 0, users: {} };
    } catch {
        return { count: 0, users: {} };
    }
}
function saveTicketCounter(ticketCounter) {
    fs.writeFileSync('tickets.json', JSON.stringify({ ticketCounter }, null, 2));
}

const cooldowns1 = new Map();
const cooldowns2 = new Map();
const cooldowns = new Map();

const client = new Client({
    intents: 3276799
});

// ----------- READY EVENTS -----------
client.once('ready', () => {
    console.log(`✨ ${client.user.username} جاهز للعمل! ✨`);
});

client.once('ready', async () => {
    const { serverid } = getConfig();
    const guild = await client.guilds.fetch(serverid);
    await guild.commands.set([
        {
            name: 'setup',
            description: 'إعداد نظام التذاكر',
            options: [
                {
                    name: 'panel_channel',
                    description: 'القناة التي سيتم فيها إرسال لوحة التذاكر',
                    type: 'CHANNEL',
                    required: true
                },
                {
                    name: 'category',
                    description: 'التصنيف الذي ستنشأ فيه التذاكر',
                    type: 'CHANNEL',
                    required: true
                }
            ]
        },
        {
            name: 'send-ticket-panel',
            description: 'إرسال لوحة التذاكر في قناة اللوحة',
        },
        {
            name: 'close-ticket',
            description: 'قفل التذكرة الحالية'
        },
        {
            name: 'rename-ticket',
            description: 'تغيير اسم التذكرة',
            options: [
                {
                    name: 'name',
                    description: 'الاسم الجديد للتذكرة',
                    type: 'STRING',
                    required: true
                }
            ]
        }
    ]);
    console.log('✅ تم تسجيل أوامر السلاش بنجاح.');
});

// ----------- SLASH COMMANDS -----------
client.on('interactionCreate', async (interaction) => {
    const config = getConfig();
    const settings = getSettings();
    let ticketCounter = getTicketCounter();

    if (interaction.isCommand()) {
        const { commandName, options, guild } = interaction;

        if (commandName === 'setup') {
            if (!interaction.member.permissions.has(Permissions.FLAGS.ADMINISTRATOR)) {
                return interaction.reply({ content: '❌ ليس لديك صلاحية استخدام هذا الأمر (أدمن فقط).', ephemeral: true });
            }
            const panelChannel = options.getChannel('panel_channel');
            const categoryChannel = options.getChannel('category');
            if (!panelChannel || !categoryChannel || categoryChannel.type !== 'GUILD_CATEGORY') {
                return interaction.reply({ content: 'يرجى تحديد قناة لوحة وتصنيف صحيح.', ephemeral: true });
            }
            const newSettings = {
                panelChannelId: panelChannel.id,
                categoryId: categoryChannel.id
            };
            fs.writeFile('settings.json', JSON.stringify(newSettings, null, 2), (err) => {
                if (err) throw err;
                interaction.reply({ content: '✅ تم حفظ الإعدادات بنجاح.', ephemeral: true });
            });
        } else if (commandName === 'send-ticket-panel') {
            if (!interaction.member.permissions.has(Permissions.FLAGS.ADMINISTRATOR)) {
                return interaction.reply({ content: '❌ ليس لديك صلاحية استخدام هذا الأمر (أدمن فقط).', ephemeral: true });
            }
            try {
                const panelChannelId = settings.panelChannelId;
                if (!panelChannelId) {
                    return interaction.reply({ content: '❌ لم يتم تعيين قناة اللوحة. استخدم أمر /setup أولاً.', ephemeral: true });
                }
                const row = new MessageActionRow()
                    .addComponents(
                        new MessageSelectMenu()
                            .setCustomId('ticket-menu')
                            .setPlaceholder('🔽︙اختر إجراء')
                            .addOptions([
                                {
                                    label: '🎫︙فتح تذكرة جديدة',
                                    value: 'open_ticket'
                                },
                                {
                                    label: '🔄︙إعادة ضبط القائمة',
                                    value: 'reset_menu'
                                }
                            ])
                    );
                const embed = new MessageEmbed()
                    .setColor('#3498db')
                    .setTitle('🖨️︙تذكرة شراء نسخ السيرفرات')
                    .setDescription(
                        `💸 **لشراء النسخ الرجاء فتح تذكرة**\n\n` +
                        `🔹 **سعر النسخ:** \`${config.price}\` كريدت\n` +
                        '━━━━━━━━━━━━━━━━━━'
                    )
                  .setThumbnail(guild.iconURL({ dynamic: true }))
                    .setFooter({ text: 'نظام التذاكر - Copy Server',  iconURL: guild.iconURL({ dynamic: true })});

                const channel = await client.channels.fetch(panelChannelId);
                if (channel && channel.type === 'GUILD_TEXT') {
                    await channel.send({ embeds: [embed], components: [row] });
                    await interaction.reply({ content: '✅ تم إرسال لوحة التذاكر بنجاح.', ephemeral: true });
                } else {
                    await interaction.reply({ content: '❌ لم يتم العثور على قناة اللوحة أو ليست قناة نصية.', ephemeral: true });
                }
            } catch (err) {
                await interaction.reply({ content: '❌ حدث خطأ أثناء إرسال لوحة التذاكر.', ephemeral: true });
            }
        } else if (commandName === 'close-ticket') {
            if (!interaction.channel.name.startsWith('ticket-')) {
                return interaction.reply({ content: '❌ هذا الأمر فقط في قنوات التذاكر.', ephemeral: true });
            }
            await interaction.reply({ content: '🕓 سيتم حذف التذكرة بعد 5 ثواني.', ephemeral: true });
            setTimeout(() => {
                interaction.channel.delete().catch(() => {});
            }, 5000);
        } else if (commandName === 'rename-ticket') {
            if (!interaction.channel.name.startsWith('ticket-')) {
                return interaction.reply({ content: '❌ هذا الأمر فقط في قنوات التذاكر.', ephemeral: true });
            }
            const newName = options.getString('name');
            await interaction.channel.setName(newName);
            await interaction.reply({ content: `✅ تم تغيير اسم التذكرة إلى: \`${newName}\``, ephemeral: true });
        }
    } else if (interaction.isSelectMenu()) {
        const { customId, values } = interaction;
        if (customId === 'ticket-menu') {
            if (values[0] === 'open_ticket') {
                try {
                    const categoryId = settings.categoryId;
                    if (!categoryId) {
                        return interaction.reply({ content: '❌ لم يتم تعيين التصنيف. استخدم أمر /setup أولاً.', ephemeral: true });
                    }
                    const guild = interaction.guild;
                    const category = guild.channels.cache.get(categoryId);
                    if (!category || category.type !== 'GUILD_CATEGORY') {
                        return interaction.reply({ content: '❌ التصنيف المحدد غير صحيح.', ephemeral: true });
                    }
                    if (ticketCounter.users[interaction.user.id]) {
                        return interaction.reply({ content: '⚠️ لديك تذكرة مفتوحة بالفعل. يرجى إغلاقها أولاً.', ephemeral: true });
                    }
                    const ticketNumber = String(ticketCounter.count + 1).padStart(2, '0');
                    const ticketChannel = await guild.channels.create(`ticket-${ticketNumber}`, {
                        type: 'GUILD_TEXT',
                        parent: categoryId,
                        permissionOverwrites: [
                            {
                                id: interaction.user.id,
                                allow: ['VIEW_CHANNEL', 'SEND_MESSAGES', 'ATTACH_FILES']
                            },
                            {
                                id: guild.roles.everyone,
                                deny: ['VIEW_CHANNEL']
                            }
                        ]
                    });
                    ticketCounter.count++;
                    ticketCounter.users[interaction.user.id] = ticketChannel.id;
                    saveTicketCounter(ticketCounter);

                    const ticketEmbed = new MessageEmbed()
                        .setColor('#f1c40f')
                        .setTitle('🎫︙تذكرتك جاهزة')
                        .setDescription(
                            `✅ **تم إنشاء تذكرتك بنجاح!**\n\n` +
                            `• يمكنك الآن طلب نسخ السيرفر أو الاستفسار.\n` +
                            `• لإغلاق التذكرة استخدم زر **قفل التذكرة ❌**.\n\n` +
                            '━━━━━━━━━━━━━━━━━━'
                        )
                        .setThumbnail(guild.iconURL({ dynamic: true }))
                        .setFooter({ text: 'نظام التذاكر - Copy Server', iconURL: guild.iconURL({ dynamic: true }) });

                    await ticketChannel.send({ content: `👤 <@${interaction.user.id}>`, embeds: [ticketEmbed] });

                    const embed = new MessageEmbed()
                        .setTitle('🖨️︙نظام نسخ السيرفرات')
                        .setDescription(
                            '✨ **مرحبًا بك في نظام نسخ السيرفرات!** ✨\n\n' +
                            '🔹 لبدء عملية النسخ اضغط على زر **`نسخ سيرفر 🖨️`**\n' +
                            '🔹 لإغلاق التذكرة اضغط على زر **`قفل التذكرة ❌`**\n' +
                            '🔹 للمساعدة اضغط على زر **`مساعدة ℹ️`**\n\n' +
                            '━━━━━━━━━━━━━━━━━━\n' +
                            '> 📢 **يرجى الالتزام بالتعليمات لضمان نجاح العملية.**'
                        )
                        .setColor('#2ecc71')
                        .setThumbnail(guild.iconURL({ dynamic: true }))
                        .setFooter({ text: 'نظام التذاكر - Copy Server', iconURL: guild.iconURL({ dynamic: true }) });

                    const row = new MessageActionRow().addComponents(
                        new MessageButton()
                            .setCustomId('copy_in_server')
                            .setStyle('PRIMARY')
                            .setEmoji('🖨️')
                            .setLabel('نسخ سيرفر'),
                        new MessageButton()
                            .setCustomId('cancel_ticket')
                            .setStyle('DANGER')
                            .setEmoji('✖️')
                            .setLabel('قفل التذكرة'),
                        new MessageButton()
                            .setCustomId('help_ticket')
                            .setStyle('SECONDARY')
                            .setEmoji('ℹ️')
                            .setLabel('مساعدة')
                    );
                    await ticketChannel.send({ embeds: [embed], components: [row] });

                    await interaction.reply({ content: `✅ تم إنشاء تذكرتك بنجاح: <#${ticketChannel.id}>`, ephemeral: true });
                } catch (err) {
                    console.error('Ticket Error:', err);
                    await interaction.reply({ content: '❌ حدث خطأ أثناء إنشاء التذكرة.', ephemeral: true });
                }
            } else if (values[0] === 'reset_menu') {
                const row = new MessageActionRow()
                    .addComponents(
                        new MessageSelectMenu()
                            .setCustomId('ticket-menu')
                            .setPlaceholder('🔽︙اختر إجراء')
                            .addOptions([
                                {
                                    label: '🎫︙فتح تذكرة جديدة',
                                    value: 'open_ticket'
                                },
                                {
                                    label: '🔄︙إعادة ضبط القائمة',
                                    value: 'reset_menu'
                                }
                            ])
                    );
                await interaction.update({ components: [row] });
                await interaction.followUp({ content: '🔄 تم إعادة ضبط القائمة بنجاح. يمكنك الآن اختيار إجراء جديد.', ephemeral: true });
            }
        }
    }
});

// ----------- BUTTONS & MODALS -----------
client.on('interactionCreate', async (interaction) => {
    const config = getConfig();
    let ticketCounter = getTicketCounter();

    if (interaction.isButton()) {
        if (interaction.customId === 'cancel_ticket') {
            if (ticketCounter.users[interaction.user.id] === interaction.channel.id) {
                delete ticketCounter.users[interaction.user.id];
                saveTicketCounter(ticketCounter);
            }
            await interaction.reply({ content: '🕓 سيتم حذف التذكرة بعد 5 ثواني.', ephemeral: true });
            setTimeout(() => {
                interaction.channel.delete().catch(() => {});
            }, 5000);
        }
        if (interaction.customId === 'help_ticket') {
            const guild = interaction.guild;
            const helpEmbed = new MessageEmbed()
                .setColor('#e67e22')
                .setTitle('ℹ️︙مساعدة وشرح نسخ السيرفر')
                .setDescription(
                    `**شرح مختصر وخطوات النسخ:**\n\n` +
                    `1️⃣︙اضغط زر **نسخ سيرفر 🖨️**.\n` +
                    `2️⃣︙أدخل توكن الحساب، أيدي السيرفر المراد نسخه، وأيدي السيرفر الهدف.\n` +
                    `3️⃣︙سيتم طلب تحويل الكريدت.\n` +
                    `4️⃣︙بعد التحويل سيتم النسخ تلقائيًا.\n\n` +
                    `• لإغلاق التذكرة: اضغط زر **قفل التذكرة ❌**.\n` +
                    `• إذا واجهت مشكلة، تواصل مع الإدارة.\n\n` +
                    '━━━━━━━━━━━━━━━━━━\n' +
                    '> ⚠️ **يجب أن يكون الحساب في السيرفرين وله صلاحيات كافية.**'
                )
                .setThumbnail(guild.iconURL({ dynamic: true }))
                .setFooter({ text: 'نظام التذاكر - Copy Server', iconURL: guild.iconURL({ dynamic: true }) });

            return interaction.reply({
                embeds: [helpEmbed],
                ephemeral: true
            });
        }
        if (interaction.customId === 'copy_in_server') {
            const modal = new Modal()
                .setCustomId('server-modalx')
                .setTitle('🖨️︙بدء عملية نسخ السيرفر');
            const tokenInput = new TextInputComponent()
                .setCustomId('token')
                .setMinLength(1)
                .setPlaceholder('توكن الحساب')
                .setStyle('SHORT')
                .setLabel('🔑 توكن الحساب');
            const idInput = new TextInputComponent()
                .setCustomId('id')
                .setMinLength(1)
                .setPlaceholder('معرف السيرفر المراد نسخه')
                .setStyle('SHORT')
                .setLabel('🆔 معرف السيرفر المراد نسخه');
            const id2Input = new TextInputComponent()
                .setCustomId('id2')
                .setMinLength(1)
                .setPlaceholder('معرف السيرفر (اللصق)')
                .setStyle('SHORT')
                .setLabel('🆔 معرف السيرفر (اللصق)');
            modal.addComponents(
                new MessageActionRow().addComponents(tokenInput),
                new MessageActionRow().addComponents(idInput),
                new MessageActionRow().addComponents(id2Input)
            );
            await interaction.showModal(modal);
        }
        if (interaction.customId === 'cancel') {
            cooldowns1.delete(interaction.user.id);
            cooldowns2.delete(interaction.user.id);
            if (ticketCounter.users[interaction.user.id] === interaction.channel.id) {
                delete ticketCounter.users[interaction.user.id];
                saveTicketCounter(ticketCounter);
            }
            await interaction.channel.delete();
        }
        if (interaction.customId === 'confirm1' && cooldowns.get(interaction.message.id) && !cooldowns2.has(interaction.user.id)) {
            const { user, token, id, id2 } = cooldowns.get(interaction.message.id);
            if (user !== interaction.user.id) return;
            await interaction.deferReply({ ephemeral: true });
            
            try {
                const client2 = new Client2({ checkUpdate: false });
                
                // تسجيل الدخول مع معالجة الأخطاء
                await client2.login(token).catch(err => {
                    console.error('Login Error:', err);
                    throw new Error('❌ التوكن غير صحيح أو حدث خطأ في تسجيل الدخول.');
                });

                const guild = client2.guilds.cache.get(id);
                const guild2 = client2.guilds.cache.get(id2);
                
                if (!guild) throw new Error('❌ لم يتم العثور على السيرفر الأول.');
                if (!guild2) throw new Error('❌ لم يتم العثور على السيرفر الثاني.');
                
                await cooldowns2.set(interaction.user.id, true);

                const guildIcon = guild.iconURL({ dynamic: true }) || '';

                await interaction.editReply({
                    embeds: [
                        new MessageEmbed()
                            .setColor('#00b894')
                            .setTitle('⏳︙الخطوة الأولى')
                            .setDescription(`**[1/5] الرجاء تحويل الكريدت بهذا الأمر:**\n\`\`\`#credit ${config.recipientId} ${config.price}\`\`\`\n━━━━━━━━━━━━━━━━━━`)
                            .setThumbnail(guildIcon)
                            .setFooter({ text: 'نظام نسخ السيرفرات', iconURL: guildIcon })
                    ],
                    ephemeral: true
                });

                let done = false;
                const price1 = config.price === 1 ? 1 : Math.floor(config.price * 0.95);
                const filter = message =>
                    config.probot_ids.includes(message.author.id) &&
                    message.content.includes(`${price1}`) &&
                    message.content.includes(`${config.recipientId}`) &&
                    message.content.includes(`${interaction.user.username}`);
                
                const pay = await interaction.channel.createMessageCollector({
                    filter,
                    max: 1,
                    time: 300000 // 5 دقائق
                });

                pay.once('collect', async () => {
                    done = true;
                    await interaction.editReply({
                        embeds: [
                            new MessageEmbed()
                                .setColor('#fdcb6e')
                                .setTitle('🗑️︙الخطوة الثانية')
                                .setDescription('**[2/5] تم التحويل بنجاح. جاري حذف كل شيء في السيرفر الهدف...**\n━━━━━━━━━━━━━━━━━━')
                                .setThumbnail(guildIcon)
                                .setFooter({ text: 'نظام نسخ السيرفرات', iconURL: guildIcon })
                        ],
                        ephemeral: true
                    });

                  
                let deletedChannels = 0, deletedRoles = 0, deletedEmojis = 0;
                for (const [, channel] of guild2.channels.cache) {
                    await channel.delete().catch(() => {});
                    deletedChannels++;
                }
                for (const [, role] of guild2.roles.cache) {
                    await role.delete().catch(() => {});
                    deletedRoles++;
                }
                for (const [, emoji] of guild2.emojis.cache) {
                    await emoji.delete().catch(() => {});
                    deletedEmojis++;
                }
                await interaction.editReply({
                    embeds: [
                        new MessageEmbed()
                            .setColor('#e17055')
                            .setTitle('🧹︙الخطوة الثالثة')
                            .setDescription(`**[3/5] تم حذف كل شيء من السيرفر الهدف**\n\n📁 القنوات: \`${deletedChannels}\`\n🏷️ الرتب: \`${deletedRoles}\`\n😀 الإيموجي: \`${deletedEmojis}\`\n━━━━━━━━━━━━━━━━━━`)
                            .setThumbnail(guildIcon)
                            .setFooter({ text: 'نظام نسخ السيرفرات', iconURL: guildIcon })
                    ],
                    ephemeral: true
                });

                // نسخ الرتب
                const roles = new Map();
                const guildRoles = [...guild.roles.cache.values()]
                    .filter(role => role.managed === false)
                    .sort((a, b) => b.rawPosition - a.rawPosition);

                let roleCount = 0;
                await interaction.editReply({
                    embeds: [
                        new MessageEmbed()
                            .setColor('#0984e3')
                            .setTitle('🏷️︙الخطوة الرابعة')
                            .setDescription(`**[4/5] جاري نسخ الرتب (${guildRoles.length})...**\n━━━━━━━━━━━━━━━━━━`)
                            .setThumbnail(guildIcon)
                            .setFooter({ text: 'نظام نسخ السيرفرات', iconURL: guildIcon })
                    ],
                    ephemeral: true
                });
                for (const role of guildRoles) {
                    try {
                        if (role.id === guild.roles.everyone.id) {
                            await guild2.roles.everyone.setPermissions(role.permissions.toArray());
                            roles.set(role.id, guild2.roles.everyone);
                        } else {
                            const createdRole = await guild2.roles.create({
                                name: role.name,
                                color: role.color,
                                hoist: role.hoist,
                                mentionable: role.mentionable,
                                permissions: role.permissions.toArray(),
                            });
                            roles.set(role.id, createdRole);
                        }
                        roleCount++;
                        if (roleCount % 5 === 0 || roleCount === guildRoles.length) {
                            await interaction.editReply({
                                embeds: [
                                    new MessageEmbed()
                                        .setColor('#0984e3')
                                        .setTitle('🏷️︙الخطوة الرابعة')
                                        .setDescription(`**[4/5] جاري نسخ الرتب:** \`${roleCount}/${guildRoles.length}\`\n━━━━━━━━━━━━━━━━━━`)
                                        .setThumbnail(guildIcon)
                                        .setFooter({ text: 'نظام نسخ السيرفرات', iconURL: guildIcon })
                                ],
                                ephemeral: true
                            });
                        }
                    } catch {}
                }

                // نسخ التصنيفات
                const categories = new Map();
                const guildCategories = [...guild.channels.cache.filter((channel) => channel.type === 'GUILD_CATEGORY').values()]
                    .sort((a, b) => a.rawPosition - b.rawPosition);

                let catCount = 0;
                await interaction.editReply({
                    embeds: [
                        new MessageEmbed()
                            .setColor('#6c5ce7')
                            .setTitle('🗂️︙الخطوة الخامسة')
                            .setDescription(`**[5/5] جاري نسخ التصنيفات (${guildCategories.length})...**\n━━━━━━━━━━━━━━━━━━`)
                            .setThumbnail(guildIcon)
                            .setFooter({ text: 'نظام نسخ السيرفرات', iconURL: guildIcon })
                    ],
                    ephemeral: true
                });
                for (const category of guildCategories) {
                    try {
                        const permissionOverwrites = [];
                        for (const [, overwrite] of category.permissionOverwrites.cache) {
                            const role = roles.get(overwrite.id);
                            if (role) {
                                permissionOverwrites.push({
                                    id: role.id,
                                    allow: overwrite.allow.toArray(),
                                    deny: overwrite.deny.toArray()
                                });
                            }
                        }
                        const createdCategory = await guild2.channels.create(category.name, {
                            type: 'GUILD_CATEGORY',
                            permissionOverwrites
                        });
                        categories.set(category.id, createdCategory);
                        catCount++;
                    } catch {}
                }

                // نسخ القنوات
                const guildChannels = [...guild.channels.cache.filter((channel) => channel.type !== 'GUILD_CATEGORY').values()]
                    .sort((a, b) => a.rawPosition - b.rawPosition);

                let chCount = 0;
                for (const channel of guildChannels) {
                    try {
                        const permissionOverwrites = [];
                        const type = channel.type === 'GUILD_TEXT' ? 'GUILD_TEXT' : channel.type === 'GUILD_VOICE' ? 'GUILD_VOICE' : 'GUILD_TEXT';
                        const parent = channel.parentId ? categories.get(channel.parentId) : null;
                        for (const [, overwrite] of channel.permissionOverwrites.cache) {
                            const role = roles.get(overwrite.id);
                            if (role) {
                                permissionOverwrites.push({
                                    id: role.id,
                                    allow: overwrite.allow.toArray(),
                                    deny: overwrite.deny.toArray()
                                });
                            }
                        }
                        await guild2.channels.create(channel.name, {
                            type,
                            permissionOverwrites,
                            parent
                        });
                        chCount++;
                        if (chCount % 5 === 0 || chCount === guildChannels.length) {
                            await interaction.editReply({
                                embeds: [
                                    new MessageEmbed()
                                        .setColor('#6c5ce7')
                                        .setTitle('📁︙الخطوة الخامسة')
                                        .setDescription(`**[5/5] جاري نسخ القنوات:** \`${chCount}/${guildChannels.length}\`\n━━━━━━━━━━━━━━━━━━`)
                                        .setThumbnail(guildIcon)
                                        .setFooter({ text: 'نظام نسخ السيرفرات', iconURL: guildIcon })
                                ],
                                ephemeral: true
                            });
                        }
                    } catch {}
                }

                // نسخ الإيموجي
                let emojiCount = 0;
                for (const [, emoji] of guild.emojis.cache) {
                    try {
                        await guild2.emojis.create(emoji.url, emoji.name);
                        emojiCount++;
                    } catch { }
                }

                // الرسالة النهائية للجميع بزخرفة موحدة وصورة السيرفر
                await interaction.channel.send({
                    embeds: [
                        new MessageEmbed()
                            .setColor('#00b894')
                            .setTitle('🎉︙تم نسخ السيرفر بنجاح!')
                            .setDescription(
                                `🏷️ الرتب: \`${roleCount}\`\n` +
                                `🗂️ التصنيفات: \`${catCount}\`\n` +
                                `📁 القنوات: \`${chCount}\`\n` +
                                `😀 الإيموجي: \`${emojiCount}\`\n\n` +
                                `━━━━━━━━━━━━━━━━━━\n` +
                                `> إذا لاحظت أي نقص أو مشكلة، تواصل مع الإدارة.`
                            )
                            .setThumbnail(guildIcon)
                            .setFooter({ text: 'نظام نسخ السيرفرات', iconURL: guildIcon })
                    ]
                });

                cooldowns1.delete(interaction.user.id);
                cooldowns2.delete(interaction.user.id);
            });
            
                pay.once('end', () => {
                    if (!done) {
                        cooldowns1.delete(interaction.user.id);
                        cooldowns2.delete(interaction.user.id);
                        interaction.editReply({
                            embeds: [
                                new MessageEmbed()
                                    .setColor('#d63031')
                                    .setTitle('⏰︙انتهى الوقت')
                                    .setDescription('⏰ **انتهى وقت التحويل ولم يتم النسخ.**\n━━━━━━━━━━━━━━━━━━')
                                    .setFooter({ text: 'نظام نسخ السيرفرات', iconURL: guildIcon })
                            ],
                            ephemeral: true
                        });
                    }
                });

            } catch (error) {
                console.error('Error in confirm1:', error);
                await interaction.editReply({
                    content: error.message || '❌ حدث خطأ أثناء معالجة طلبك.',
                    ephemeral: true
                });
                cooldowns1.delete(interaction.user.id);
                cooldowns2.delete(interaction.user.id);
            }
        }
    }
    
    if (interaction.isModalSubmit()) {
        if (interaction.customId === 'server-modalx' && !cooldowns1.has(interaction.user.id)) {
            const token = interaction.fields.getTextInputValue('token');
            const id = interaction.fields.getTextInputValue('id');
            const id2 = interaction.fields.getTextInputValue('id2');
            
            await interaction.deferReply({ ephemeral: true });
            
            try {
                const client2 = new Client2({ checkUpdate: false });
                
                // تسجيل الدخول مع معالجة الأخطاء
                await client2.login(token).catch(err => {
                    console.error('Login Error:', err);
                    throw new Error('❌ التوكن غير صحيح أو حدث خطأ في تسجيل الدخول.');
                });

                const guild = client2.guilds.cache.get(id);
                const guild2 = client2.guilds.cache.get(id2);
                
                if (!guild) throw new Error('❌ لم يتم العثور على السيرفر الأول.');
                if (!guild2) throw new Error('❌ لم يتم العثور على السيرفر الثاني.');
                
                await cooldowns1.set(interaction.user.id, true);
                
                const row = new MessageActionRow().addComponents(
                    new MessageButton()
                        .setCustomId('confirm1')
                        .setStyle('SUCCESS')
                        .setLabel('تأكيد ✅'),
                    new MessageButton()
                        .setCustomId('cancel')
                        .setStyle('SECONDARY')
                        .setLabel('إلغاء ❌')
                );
                
                const msg = await interaction.editReply({
                    content: `🖨️ هل أنت متأكد أنك تريد نسخ **${guild.name}** إلى **${guild2.name}**؟`,
                    components: [row],
                    ephemeral: true
                });
                
                cooldowns.set(msg.id, {
                    user: interaction.user.id,
                    token,
                    id,
                    id2
                });
                
            } catch (error) {
                console.error('Error in modal submit:', error);
                await interaction.editReply({
                    content: error.message || '❌ حدث خطأ أثناء معالجة طلبك.',
                    ephemeral: true
                });
                cooldowns1.delete(interaction.user.id);
            }
        }
    }
});

// ----------- CHANNEL DELETE -----------
client.on('channelDelete', async (channel) => {
    let ticketCounter = getTicketCounter();
    if (channel.type === 'GUILD_TEXT' && ticketCounter && ticketCounter.users) {
        const userId = Object.keys(ticketCounter.users).find(key => ticketCounter.users[key] === channel.id);
        if (userId) {
            delete ticketCounter.users[userId];
            saveTicketCounter(ticketCounter);
        }
    }
});

// تسجيل الدخول مع معالجة الأخطاء
const { token } = getConfig();
client.login(token).catch(err => {
    console.error('Failed to login:', err);
    process.exit(1);
});