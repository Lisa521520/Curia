// Modified for Curia; see MODIFICATIONS.md.
// Application-owned text. Values and external content are passed separately.
export const MESSAGES = {
  "SelectionComment.addToConversation": { "zh": "添加到对话", "en": "Add to conversation" },
  "SelectionComment.askInSideChat": { "zh": "在侧边聊天中提问", "en": "Ask in side chat" },
  "ComposerStats.counts": { "zh": "{turns} 轮 {steps} 步", "en": "{turns} turns {steps} steps" },
  "ComposerStats.tokensPerSecond": { "zh": "{tps} tok/s", "en": "{tps} tok/s" },
  "ComposerStats.tokenCount": { "zh": "{count} tok", "en": "{count} tok" },
  "ComposerStats.cacheHit": { "zh": "缓存命中 {percent}%", "en": "Cache hit {percent}%" },
  "ComposerStats.cacheHitLabel": { "zh": "缓存命中", "en": "Cache hit" },
  "ComposerStats.thousand": { "zh": "{value}K", "en": "{value}K" },
  "ComposerStats.million": { "zh": "{value}M", "en": "{value}M" },
  "ComposerStats.seconds": { "zh": "{seconds}秒", "en": "{seconds}s" },
  "ComposerStats.minutesSeconds": { "zh": "{minutes}分{seconds}秒", "en": "{minutes}m{seconds}s" },
  "ComposerStats.dialogTitle": { "zh": "会话统计", "en": "Session statistics" },
  "ComposerStats.usageTitle": { "zh": "Token 用量", "en": "Token usage" },
  "ComposerStats.llmTime": { "zh": "模型用时", "en": "LLM time" },
  "ComposerStats.toolTime": { "zh": "工具调用用时", "en": "Tool time" },
  "ComposerStats.ttft": { "zh": "首 token 平均（TTFT）", "en": "Avg time to first token (TTFT)" },
  "ComposerStats.speed": { "zh": "输出速度（TPS）", "en": "Tokens per second (TPS)" },
  "ComposerStats.uncachedInput": { "zh": "未缓存输入", "en": "Uncached input" },
  "ComposerStats.cacheRead": { "zh": "缓存读取", "en": "Cache read" },
  "ComposerStats.cacheWrite": { "zh": "缓存写入", "en": "Cache write" },
  "ComposerStats.output": { "zh": "输出", "en": "Output" },
  "ComposerStats.contextHeadline": { "zh": "上下文已用", "en": "Context used" },
  "ComposerStats.contextUsed": { "zh": "上下文已用 {percent}%", "en": "{percent}% of context used" },
  "ComposerStats.contextSystem": { "zh": "系统提示词", "en": "System prompt" },
  "ComposerStats.contextTools": { "zh": "工具定义", "en": "Tool definitions" },
  "ComposerStats.contextMessages": { "zh": "对话消息", "en": "Messages" },
  "ChatQuoteCards.annotationsCount": { "zh": "{count} 条注释", "en": "Annotations ({count})" },
  "ChatQuoteCards.showQuotedPassages": { "zh": "查看 {count} 条引用与注释", "en": "Show {count} quoted passages and notes" },
  "ChatQuoteCards.selectedText": { "zh": "所选文本", "en": "Selected text" },
  "ChatQuoteCards.editSelectedText": { "zh": "编辑所选文本", "en": "Edit selected text" },
  "ChatQuoteCards.clearAnnotations": { "zh": "清除所有注释", "en": "Clear all annotations" },
  "Start.historyButton": { zh: "历史会话", en: "Chat history" },
  "History.manage": { zh: "管理权限", en: "Manage access" },
  "History.legacyNotice": { zh: "当前后端可直接读取全部历史，无法逐次询问。", en: "This backend allows direct history access and cannot ask each time." },
  "History.legacy": { zh: "当前后端不支持逐次询问。开启后，智能体可以直接读取所有会话、任务和讨论。", en: "This backend cannot ask each time. Enabling history gives agents direct access to all chats, tasks and groups." },
  "History.messageTime": { zh: "消息时段", en: "Message dates" },
  "History.unresolvedTitle": { zh: "允许返回查询结果吗？", en: "Share the lookup result?" },
  "History.unresolved": { zh: "没有找到唯一对应的记录。允许后仅告知发起方未找到，不会发送正文。", en: "No unique match. Allowing will only report that no record was found. No messages will be shared." },
  "History.local": { zh: "工具当前配置的服务", en: "Tool’s configured service" },
  "History.stale": { zh: "请求已结束或连接已断开。", en: "The request ended or the connection was interrupted." },
  "History.noTitle": { zh: "未命名", en: "Untitled" },
  "History.another": { zh: "还有 {count} 项等候确认", en: "{count} more pending" },
  "History.revocation": { zh: "超时自动拒绝。可在「设置 → 运行与权限」修改授权，已发送的内容无法撤回。", en: "An unanswered request expires. Change access in Settings → Run & permissions. Sent information cannot be recalled." },
  "History.turnOff": { zh: "关闭历史读取", en: "Turn off history access" },
  "History.deny": { zh: "拒绝", en: "Deny" },
  "History.once": { zh: "仅允许这一次", en: "Allow once" },
  "History.readDiscussion": { zh: "发送讨论主题、成员及所选时段的发言，最多约 {count} 个字符。", en: "Shares the topic, members and posts in this period, up to about {count} characters." },
  "History.readTask": { zh: "发送任务详情、状态、项目、重做或取消原因及所选时段的关联聊天，最多约 {count} 个字符。", en: "Shares task details, status, projects, retry or cancellation reasons, and related messages in this period, up to about {count} characters." },
  "History.readConversation": { zh: "发送所选时段的聊天正文、标题和项目信息，最多约 {count} 个字符。", en: "Shares chat messages in this period, the title and project information, up to about {count} characters." },
  "History.discussion": { zh: "讨论", en: "Group" },
  "History.task": { zh: "任务", en: "Task" },
  "History.conversation": { zh: "会话", en: "Chat" },
  "History.search": { zh: "本次会检索消息正文，仅返回匹配的记录信息。", en: "The search checks message text on the backend and returns only matching record information." },
  "History.list": { zh: "仅返回最多 {count} 条会话、任务和讨论的标题、编号、时间、项目和成员等信息。读取正文需要再次询问。", en: "Returns up to {count} chat, task and group entries with metadata such as titles, IDs, dates, projects and members. Reading their content requires separate approval." },
  "History.span": { zh: "{start} 至 {end}", en: "{start} to {end}" },
  "History.until": { zh: "截至 {time}", en: "Up to {time}" },
  "History.time": { zh: "时间范围", en: "Time range" },
  "History.target": { zh: "读取对象", en: "Requested record" },
  "History.destination": { zh: "模型服务", en: "Model service" },
  "History.source": { zh: "发起会话", en: "Requesting chat" },
  "History.titleRead": { zh: "允许读取这条记录的正文吗？", en: "Allow reading this record?" },
  "History.titleList": { zh: "允许这次查询历史记录列表吗？", en: "Allow this history lookup?" },
  "History.confirmAll": { zh: "允许智能体直接读取全部 Curia 记录？\n会话、任务和讨论的标题与内容可发给模型服务商；已发出的内容无法撤回。", en: "Allow agents to read all Curia records without asking?\nChat, task and group titles and content may be sent to the model provider. Sent content cannot be recalled." },
  "History.unrestricted": { zh: "智能体可直接读取历史会话，包括无人值守任务；已发出的内容无法撤回。", en: "Agents can read history without asking, including unattended runs. Sent content cannot be recalled." },
  "History.disabled": { zh: "历史工具已关闭；粘贴内容和已插入的引用仍会发送。", en: "History tools are off. Pasted text and existing references are still sent." },
  "History.policy": { zh: "每次询问会分别审批列表和正文；已发给模型的内容无法撤回。", en: "Asks separately before listing and reading history. Sent content cannot be recalled." },
  "History.all": { zh: "允许全部", en: "Allow all" },
  "History.ask": { zh: "每次询问", en: "Ask each time" },
  "History.off": { zh: "关闭", en: "Off" },
  "AgentProfiles.summaryCancelled": {"zh": "已取消 {count}", "en": "{count} cancelled"},
  "AgentProfiles.summaryQueued": {"zh": "排队 {count}", "en": "{count} queued"},
  "AgentProfiles.summaryStarting": {"zh": "启动中 {count}", "en": "{count} starting"},
  "DiscussionPermission.groupSetting": {"zh":"在讨论中更改权限","en":"Change permissions in the discussion"},
  "DiscussionPermission.traePlan": {"zh":"TRAE CLI 成员使用计划模式。","en":"TRAE CLI members use plan mode."},
  "DiscussionPermission.confirmNewMember": {"zh":"新成员将获得完全访问权限，可无需审批运行命令，并可访问项目外的文件。是否添加？","en":"The new member will have full access. They can run commands without approval and access files outside the project. Add this member?"},
  "DiscussionPermission.confirmFullAccess": {"zh":"此讨论的所有成员都将获得完全访问权限。可无需审批运行命令，并可访问项目外的文件。是否继续？","en":"All members of this discussion will gain full access. They can run commands without approval and access files outside the project. Continue?"},
  "SearchPalette.retryFailed": {"zh": "按 Alt+Enter 重试所有失败的搜索", "en": "Press Alt+Enter to retry all failed searches"},
  "SearchPalette.filesFailed": {"zh": "文件搜索失败", "en": "Couldn’t search files"},
  "SearchPalette.messagesFailed": {"zh": "会话内容搜索失败", "en": "Couldn’t search chat messages"},
  "SearchPalette.searching": {"zh": "正在搜索…", "en": "Searching…"},
  "SearchPalette.startTask": {"zh":"新建任务","en":"New task"},
  "SearchPalette.startDiscussion": {"zh":"新建讨论","en":"New discussion"},
  "SearchPalette.startChat": {"zh":"新建单聊","en":"New chat"},
  "SearchPalette.searchActions": {"zh":"搜索操作","en":"Find an action"},
  "SearchPalette.actions": {"zh":"操作","en":"Actions"},
  "SearchPalette.findText": {"zh":"搜索聊天和任务正文","en":"Search chat and task messages"},
  "SearchPalette.text": {"zh":"文本","en":"Text"},
  "SearchPalette.projectError": {"zh":"无法读取最近的项目","en":"Couldn’t load recent projects"},
  "SearchPalette.projects": {"zh":"项目","en":"Projects"},
  "SearchPalette.recentProjects": {"zh":"最近的文件夹","en":"Recent folders"},
  "SearchPalette.recentFiles": {"zh":"最近的文件","en":"Recent files"},
  "SearchPalette.chats": {"zh":"聊天","en":"Chats"},
  "SearchPalette.quick": {"zh":"快捷操作","en":"Quick actions"},
  "SearchPalette.openFolder": {"zh":"打开文件夹","en":"Open folder"},
  "SearchPalette.newChat": {"zh":"新聊天","en":"New chat"},
  "SearchPalette.curia": {"zh":"搜索 Curia","en":"Search Curia"},
  "SearchPalette.includeClosedTasks": {"zh":"包含已结束任务","en":"Include closed tasks"},
  "SearchPalette.includeArchivedItems": {"zh":"包含已归档会话和已结束任务","en":"Include archived chats and closed tasks"},
  "SearchPalette.externalFailed": {"zh":"外部会话搜索失败","en":"Couldn’t search external sessions"},
  "SearchPalette.importContinue": {"zh":"导入并继续","en":"Import and continue"},
  "SearchPalette.importQuestion": {"zh":"将 {agent} 的「{title}」导入 Curia？","en":"Import “{title}” from {agent} into Curia?"},
  "SearchPalette.importFailed": {"zh":"会话未导入。可重试或选择其他会话。","en":"Session not imported. Retry or select another chat."},
  "SearchPalette.partial": {"zh":"未找到匹配项，{agents} 会话未能读取。","en":"No matches found. Could not read sessions from {agents}."},
  "ChatProjects.primaryProjectLabel": {"zh": "主项目", "en": "Primary project"},
  "composerPlaceholder.nextMessage": {"zh": "输入下一条消息…", "en": "Enter the next message…"},
  "ConversationDraft.reuseShort": {"zh": "沿用配置 · 不继承历史", "en": "Reuse configuration · No history"},
  "ArchivedBar.readOnly": {"zh": "只读", "en": "Read-only"},
  "DiscussionView.ambiguousMention": {"zh": "@{name} 的收件人不明确，请选择收件人", "en": "Choose the recipient for @{name}."},
  "DiscussionView.discussThisDraftHint": {"zh": "讨论此稿", "en": "Discuss this draft"},
  "DiscussionView.discussThisReportHint": {"zh": "讨论此报告", "en": "Discuss this report"},
  "DiscussionView.draftFromThisHint": {"zh": "据此起草一份文稿", "en": "Draft a document from this"},
  "DiscussionView.createTaskFromDraftHint": {"zh": "从定稿新建任务", "en": "Create task from draft"},
  "DiscussionView.createTaskFromAnswerHint": {"zh": "从回答新建任务", "en": "Create task from answer"},
  "DiscussionView.createTaskFromConclusionsHint": {"zh": "从结论新建任务", "en": "Create task from conclusions"},
  "DiscussionView.namesWaitForResearch": {"zh": "调研中，暂不能 @成员", "en": "You can’t @ members during research"},
  "DiscussionDraft.settingsLabel": {"zh": "讨论设置", "en": "Discussion settings"},
  "ChatWorking.backgroundElapsed": {"zh": "后台 {duration}", "en": "Background {duration}"},
  "ChatWorking.turnElapsed": {"zh": "本轮 {duration}", "en": "Turn {duration}"},
  "AgentAvatar.change": {"zh": "更换图标", "en": "Change icon"},
  "TeamAvatar.title": {"zh": "团队图标", "en": "Team icons"},
  "TeamAvatar.availableHint": {"zh": "灰显徽标已被其他团队使用。", "en": "Dimmed badges are used by other teams."},
  "AgentAvatar.title": {"zh": "智能体图标", "en": "Agent icons"},
  "AgentAvatar.count": {"zh": "{count} 个", "en": "{count} icons"},
  "AgentAvatar.automatic": {"zh": "自动分配", "en": "Assign automatically"},
  "AgentAvatar.choose": {"zh": "选择图标", "en": "Choose icon"},
  "AgentAvatar.number": {"zh": "图标 {number}", "en": "Icon {number}"},
  "AgentAvatar.usedBy": {"zh": "已由 {name} 使用", "en": "Used by {name}"},
  "AgentAvatar.availableHint": {"zh": "灰显图标已被其他智能体使用。", "en": "Dimmed icons are used by other agents."},
  "AgentAvatar.unsupported": {"zh": "其他配置已保存，但当前连接的核心版本不支持保存图标。", "en": "Other settings were saved, but this core version cannot save the icon."},
  "AgentAvatar.fullHint": {"zh": "全部图标已被使用；可重复选择。", "en": "All icons are in use; you may reuse one."},
  "AgentChannels.wecom-invalid-credentials": {"zh": "Bot ID 或 Secret 无效。", "en": "The Bot ID or Secret is invalid."},
  "AgentChannels.wecom-auth-timeout": {"zh": "企业微信未及时确认连接。", "en": "WeCom did not confirm the connection in time."},
  "AgentChannels.wecom-connection-replaced": {"zh": "机器人已在其他位置连接。", "en": "The bot is connected elsewhere."},
  "AgentChannels.wecom-access-revoked": {"zh": "接入授权已变更。", "en": "Access to the connection changed."},
  "AgentChannels.wecom-delivery-expired": {"zh": "等待发送超时。", "en": "The message expired while waiting to send."},
  "AgentChannels.wecom-stream-expired": {"zh": "这条回复已过期。", "en": "The reply expired."},
  "AgentChannels.wecom-rate-limit": {"zh": "企业微信限制了发送频率。", "en": "WeCom limited the sending rate."},
  "AgentChannels.wecom-offline": {"zh": "机器人未连接。", "en": "The bot is offline."},
  "AgentChannels.wecom-unconfirmed": {"zh": "没有收到企业微信的发送确认。", "en": "WeCom did not confirm receipt."},
  "AgentChannels.wecom-invalid-delivery": {"zh": "这条回复无法发送。", "en": "This reply could not be sent."},
  "AgentChannels.wecom-rejected": {"zh": "企业微信拒绝发送。", "en": "WeCom rejected the message."},
  "Common.cancel": { "zh": "取消", "en": "Cancel" },
  "Common.delete": { "zh": "删除", "en": "Delete" },
  "Common.close": { "zh": "关闭", "en": "Close" },
  "Common.saving": { "zh": "保存中…", "en": "Saving…" },
  "Common.save": { "zh": "保存{value1}", "en": "Save{value1}" },
  "Common.name": { "zh": "名称", "en": "Name" },
  "Common.description": { "zh": "说明", "en": "Description" },
  "Common.confirmDeletion": { "zh": "确认删除", "en": "Confirm deletion" },
  "Common.connectToCoreToView": { "zh": "连接核心后查看。", "en": "Connect to Curia core to view." },
  "Common.saveAndTest": { "zh": "保存并测试", "en": "Save and test" },
  "Common.testConnection": { "zh": "测试连接", "en": "Test connection" },
  "Common.alreadySetLeaveEmptyToKeep": { "zh": "已设置，留空不改", "en": "Already set; leave empty to keep" },
  "Common.use": { "zh": "使用", "en": "Use" },
  "Common.chooseAnotherFolder": { "zh": "选择其他文件夹…", "en": "Choose another folder…" },
  "Common.retry": { "zh": "重试", "en": "Retry" },
  "Common.show": { "zh": "显示", "en": "Show" },
  "Common.default": { "zh": "默认", "en": "Default" },
  "backdrops.fromSlackTheme": { "zh": "取自 Slack 的 {name} 主题", "en": "From Slack's {name} theme" },
  "ResumableSessions.desktop": { "zh": "桌面", "en": "Desktop" },
  "ResumableSessions.handoff": { "zh": "历史移交", "en": "History handoff" },
  "ResumableSessions.handoffHint": { "zh": "下一条消息会通过已导入的历史继续，不恢复来源产品的原生会话。", "en": "Your next message continues from the imported history in a new native session." },
  "ConversationChat.deliverables": {"zh":"产物","en":"Deliverables"},
  "AgentSettings.syncFailed": {"zh":"智能体设置同步失败","en":"Could not sync agent settings"},
  "ComposerPredictions.setting": { "zh": "输入预测", "en": "Input predictions" },
  "WindowsCaption.minimize": { "zh": "最小化", "en": "Minimize" },
  "WindowsCaption.maximize": { "zh": "最大化", "en": "Maximize" },
  "WindowsCaption.restore": { "zh": "还原", "en": "Restore" },
  "WindowsCaption.close": { "zh": "关闭窗口", "en": "Close window" },
  "ProviderPicker.switch": { "zh": "更换服务商", "en": "Switch provider" },
  "ProviderPicker.unavailable": { "zh": "服务商不可用", "en": "Provider unavailable" },
  "SessionBell.title": { "zh": "会话通知", "en": "Session notifications" },
  "SessionBell.turnEnd": { "zh": "回合结束", "en": "Turn finished" },
  "SessionBell.question": { "zh": "提问", "en": "Question" },
  "SessionBell.approval": { "zh": "审批", "en": "Approval" },
  "SessionBell.onlyUnfocused": { "zh": "仅在窗口处于后台时通知", "en": "Only notify in the background" },
  "SessionBell.test": { "zh": "发送测试", "en": "Send test" },
  "SessionBell.testBody": { "zh": "这是一条测试通知。", "en": "This is a test notification." },
  "ProviderPicker.unavailableHint": { "zh": "服务商已删除或不支持当前智能体，请重新选择或检查设置。", "en": "This provider was removed or no longer serves this agent. Choose another or check settings." },
  "ProviderPicker.switchConfirm": { "zh": "更换服务商会重启智能体，保留聊天记录。继续吗？", "en": "Switch providers and restart the agent with this conversation’s history?" },
  "ProviderPicker.inherited": { "zh": "沿用上级配置", "en": "Inherited configuration" },

  "ProjectTrustDialog.skipOnce": { "zh": "本次不运行，继续", "en": "Skip this time and continue" },
  "Backdrop.presetAurora": {"zh":"极光紫蓝","en":"Aurora"},
  "Backdrop.presetSunset": {"zh":"落日余晖","en":"Sunset"},
  "Backdrop.presetNebula": {"zh":"静谧星云","en":"Nebula"},
  "Backdrop.presetForest": {"zh":"深海森光","en":"Forest"},
  "Backdrop.originAurora": {"zh":"Curia 内置渐变：极光般的紫蓝光晕","en":"Curia gradient: violet and blue aurora"},
  "Backdrop.originSunset": {"zh":"Curia 内置渐变：落日般的暖色余晖","en":"Curia gradient: warm sunset glow"},
  "Backdrop.originNebula": {"zh":"Curia 内置渐变：静谧的星云色彩","en":"Curia gradient: quiet nebula colors"},
  "Backdrop.originForest": {"zh":"Curia 内置渐变：深海与森林的微光","en":"Curia gradient: deep ocean and forest light"},
  "IntegrationHelp.sourceTitle": {"zh": "缺少你需要的任务来源？", "en": "Missing a task source you need?"},
  "IntegrationHelp.sourceDescription": {"zh": "告诉作者你想接入什么，也可以开发自己的来源插件。", "en": "Tell the author what you need, or build your own task source plugin."},
  "IntegrationHelp.agentTitle": {"zh": "没有你常用的 Agent？", "en": "Can't find your usual Agent?"},
  "IntegrationHelp.agentDescription": {"zh": "告诉作者你希望支持哪个 Agent，或了解如何接入。自行接入需修改 Curia 源码。", "en": "Tell the author which Agent you'd like supported, or learn how to add it. Adding an Agent requires changes to Curia's source code."},
  "IntegrationHelp.sourceRequest": {"zh": "来源接入请求", "en": "Task source integration request"},
  "IntegrationHelp.agentRequest": {"zh": "Agent 接入请求", "en": "Agent integration request"},
  "IntegrationHelp.issue": {"zh": "提 Issue", "en": "Open an issue"},
  "IntegrationHelp.developmentGuide": {"zh": "开发指南", "en": "Development guide"},
  "IntegrationHelp.integrationGuide": {"zh": "接入指南", "en": "Integration guide"},
  "ProjectChoices.worktree": {"zh": "工作区副本", "en": "Worktree copies"},
  "ProjectChoices.copy": {"zh": "副本", "en": "Copy"},
  "ProjectChoices.detached": {"zh": "未关联分支", "en": "Detached HEAD"},
  "ProjectChoices.source": {"zh": "源项目：{path}", "en": "Source project: {path}"},
  "ContactAuthor.createIssue": {"zh": "在 Curia 的 GitHub 仓库创建问题（预填下方已预览信息）", "en": "Create an issue in Curia's GitHub repository with the previewed details"},
  "ContactAuthor.title": {"zh": "问题反馈", "en": "Report a problem"},
  "ContactAuthor.description": {"zh": "请先核对下方问题信息；点击 GitHub Issue 将打开 Curia 的反馈页，提交前仍可编辑。", "en": "Review the details below first. GitHub Issue opens Curia's feedback page, where you can edit them before submitting."},
  "ContactAuthor.preview": {"zh": "查看问题信息", "en": "Preview problem details"},
  "ContactAuthor.reportHint": {"zh": "仅包含版本、系统、语言和本次错误；常见密钥和本机绝对路径已隐藏。请在复制或打开 GitHub 前检查内容，不要分享私人数据。", "en": "Includes the version, OS, language and this error only. Common secrets and local absolute paths are hidden. Review before copying or opening GitHub, and do not share private data."},
  "ContactAuthor.copy": {"zh": "复制问题信息", "en": "Copy problem details"},
  "ContactAuthor.copied": {"zh": "已复制，可在核对后用于反馈。", "en": "Copied. Review before sharing in a feedback issue."},
  "ContactAuthor.copyFailed": {"zh": "复制失败，请展开问题信息后手动复制。", "en": "Could not copy. Expand the problem details and copy them manually."},
  "ContactAuthor.crashed": {"zh": "界面遇到了异常，可以重新加载，或联系作者帮忙。", "en": "The interface encountered an error. Reload it or contact the author for help."},
  "ContactAuthor.reload": {"zh": "重新加载", "en": "Reload"},
  "ProfileEditor.basics": {"zh":"基础配置","en":"Basics"},
  "ProfileEditor.basicsHint": {"zh":"身份、指令与模型","en":"Identity, instructions and model"},
  "ProfileEditor.tools": {"zh":"能力与协作","en":"Tools & delegation"},
  "ProfileEditor.toolsHint": {"zh":"技能、MCP 与可委派对象","en":"Skills, MCP and delegates"},
  "ProfileEditor.navigation": {"zh":"智能体配置分区","en":"Agent configuration sections"},
  "ProfileEditor.unsaved": {"zh":"有未保存的更改","en":"Unsaved changes"},
  "ProfileEditor.saved": {"zh":"配置已保存","en":"Configuration saved"},
  "ProfileEditor.draftMemory": {"zh":"本机存储不可用，请关闭前保存草稿。","en":"Draft kept in this window. Local storage is unavailable; save before closing."},
  "ProfileEditor.saveHint": {"zh":"新会话使用新配置，运行中的任务不受影响。","en":"Saved changes apply to new conversations. Running tasks keep their configuration."},
  "ProfileEditor.discard": {"zh":"放弃更改","en":"Discard changes"},
  "ProfileEditor.discardQuestion": {"zh":"放弃更改并恢复上次保存的配置？","en":"Discard unsaved changes? The last saved configuration will be restored."},
  "ProfileEditor.saving": {"zh":"保存中…","en":"Saving…"},
  "ProfileEditor.inherited": {"zh":"沿用所选外部智能体的设置","en":"Inherit the selected external agent's settings"},
  "ProfileEditor.noAgents": {"zh":"暂无可调用的智能体。","en":"No other agents are available to delegate to."},
  "ProfileEditor.noTeams": {"zh":"暂无可调用的团队。","en":"No development teams are available."},
  "ProfileEditor.nameRequired": {"zh":"请填写名称。","en":"Enter an agent name."},
  "TeamCalls.title": {"zh": "团队", "en": "Teams"},
  "TeamCalls.callable": {"zh": "可调用的团队", "en": "Callable teams"},
  "TeamCalls.openTask": {"zh": "打开团队任务", "en": "Open team task"},
  "TeamCalls.queued": {"zh": "等待启动", "en": "Queued"},
  "TeamCalls.starting": {"zh": "启动中", "en": "Starting"},
  "TeamCalls.running": {"zh": "执行中", "en": "Running"},
  "TeamCalls.awaiting": {"zh": "等你处理", "en": "Needs attention"},
  "TeamCalls.paused": {"zh": "已暂停", "en": "Paused"},
  "TeamCalls.review": {"zh": "待验收", "en": "Awaiting review"},
  "TeamCalls.failed": {"zh": "未能完成", "en": "Failed"},
  "TeamCalls.cancelled": {"zh": "已取消", "en": "Cancelled"},
  "DelegationDelivery.paused": {"zh": "结果回传已暂停", "en": "Result delivery paused"},
  "DelegationDelivery.uncertain": {"zh": "结果是否送达仍待确认，已暂停回传", "en": "Result delivery paused pending confirmation"},
  "DelegationDelivery.retry": {"zh": "重试回传", "en": "Retry delivery"},
  "DelegationDelivery.failed": {"zh": "主会话未能接收结果", "en": "Result could not be sent to the parent conversation"},
  "DelegationDelivery.markHandled": {"zh": "标记已处理", "en": "Mark handled"},
  "DelegationDelivery.markHandledConfirm": {"zh": "将这批结果标记为已处理？结果仍可从委派卡片查看，后续结果会继续回传。", "en": "Mark these results as handled? They’ll stay on the delegation cards, and later results will resume delivery."},
  "DelegationDelivery.stateChanged": {"zh": "回传状态已变化，请查看卡片上的最新状态。", "en": "Delivery status changed. Check the latest status on the card."},

  "ChatDelivery.sending": { zh: "发送中…", en: "Sending…" },
  "ChatDelivery.failedSummary": { zh: "发送失败", en: "Send failed" },
  "ChatDelivery.unconfirmed": { zh: "送达待确认", en: "Delivery unconfirmed" },
  "ChatDelivery.details": { zh: "查看详情", en: "View details" },
  "ChatDelivery.hideDetails": { zh: "收起详情", en: "Hide details" },
  "ChatDelivery.uncertain": { zh: "提交结果待确认，消息可能已经送达。请先检查本轮输出，再决定是否重新发送。", en: "Delivery is unconfirmed; the message may have reached the agent. Check this turn before sending it again." },
  "ChatDelivery.editAndSend": { zh: "编辑后发送", en: "Edit to send" },
  "ChatDelivery.editImagesFull": {
    "zh": "当前草稿没有足够的图片位置。移除几张图片或发出当前草稿后，可继续编辑原消息。",
    "en": "There is not enough room for the images in this draft. Remove some images or send this draft before editing the original message."
  },
  "ChatDelivery.editStorageUnavailable": {
    "zh": "无法保存编辑草稿，已保留原消息。",
    "en": "The draft could not be saved. The original message was kept."
  },
  "ChatDelivery.recoverQueuedEdit": {
    "zh": "恢复排队编辑：{message}",
    "en": "Recover queued edit: {message}"
  },
  "ChatDelivery.unlockInput": {
    "zh": "解除输入锁定",
    "en": "Unlock input"
  },
  "ChatDelivery.syncStatus": { zh: "同步发送状态", en: "Sync delivery status" },
  "ChatDelivery.restoreInput": { zh: "恢复到输入框", en: "Restore to input" },
  "ChatDelivery.removeLocal": { zh: "移除本地记录", en: "Remove local record" },
  "ChatDelivery.removeLocalHint": { zh: "仅移除这条本地发送记录，不会停止或撤销 Agent 的执行", en: "Only removes this local delivery record; it does not stop or undo the agent's work." },
  "ChatDelivery.agentGone": { zh: "Agent 进程已失效，请重新连接后重试", en: "The agent process is no longer available. Reconnect and retry." },
  "ChatDelivery.alreadyRunning": { zh: "这个会话已有 Agent 在运行", en: "An agent is already running in this conversation." },
  "ChatDelivery.notSent": { zh: "消息未发送，请重试", en: "Message not sent. Try again." },
  "ChatDelivery.requiresNewerCore": { zh: "当前后台版本不支持安全重试，请更新后台", en: "Update the backend to retry this message safely." },
  "ChatDelivery.taskRetryUpgrade": { zh: "请在任务页的输入框发送新消息，或更新后台后重试此回合。", en: "Send a new message from the task page, or update the backend to retry this turn." },
  "ChatDelivery.taskRetrySyncUpgrade": { zh: "请在任务页查看回合输出，或更新后台后同步重试状态。", en: "Check the turn output on the task page, or update the backend to sync retry status." },
  "SourceFix.state.queued": {"zh": "任务排队中", "en": "Task queued"},
  "SourceFix.state.preparing": {"zh": "准备任务", "en": "Preparing task"},
  "SourceFix.state.working": {"zh": "任务进行中", "en": "Task in progress"},
  "SourceFix.state.checking": {"zh": "检查任务结果", "en": "Checking task"},
  "SourceFix.state.opening-pr": {"zh": "创建 PR 中", "en": "Opening PR"},
  "SourceFix.state.ready": {"zh": "已交付，等待验收", "en": "Delivered; awaiting acceptance"},
  "SourceFix.state.waiting-user": {"zh": "任务需要你处理", "en": "Task needs you"},
  "SourceFix.state.failed": {"zh": "自动任务失败", "en": "Automatic task failed"},
  "SourceFix.state.skipped": {"zh": "没有新建任务", "en": "No task opened"},
  "SourceFix.state.handed-over": {"zh": "任务已转为人工处理", "en": "Task handed over"},
  "AutoInvestigation.automatic": {"zh": "自动", "en": "Auto"},
  "AutoInvestigation.awaitingReply": {"zh": "等回复", "en": "Awaiting a reply"},
  "SourceRework.cycle": {"zh": "第 {cycle} 轮", "en": "Round {cycle}"},
  "SourceRework.returned": {"zh": "最近一次打回：「{from}」→「{to}」", "en": "Last sent back: “{from}” → “{to}”"},
  "SourceRework.handbacks": {"zh": "PR 反馈已自动交回 {count} 次", "en": "PR feedback handed back {count} times"},
  "SourceRework.accepted": {"zh": "已自动验收", "en": "Accepted automatically"},
  "SourceRework.acceptedDone": {"zh": "事项已在平台上变为「{status}」，任务已自动验收", "en": "The issue is now “{status}” on the tracker; the task was accepted automatically"},
  "SourceRework.acceptedDoneBy": {"zh": "事项已在平台上变为「{status}」（处理人 {assignee}），任务已自动验收", "en": "The issue is now “{status}” on the tracker (assigned to {assignee}); the task was accepted automatically"},
  "SourceRework.acceptedMerged": {"zh": "任务的 PR 已全部合并，任务已自动验收", "en": "All of the task’s PRs were merged; the task was accepted automatically"},
  "SourceRework.reassigned": {"zh": "事项已改派给 {assignee}，不再跟进，任务留在待验收", "en": "The issue was reassigned to {assignee}; no longer followed, the task stays in review"},
  "SourceRework.cycleLimit": {"zh": "事项又被打回，已到第 3 个周期，需要你处理", "en": "Sent back again in its third round; needs you"},
  "SourceRework.expired": {"zh": "交接后已跟进 30 天，不再跟进，任务留在待验收", "en": "Followed for 30 days after the handover; no longer followed, the task stays in review"},
  "SourceRework.pullLimit": {"zh": "PR 的反馈已自动交回 3 次，仍有问题，需要你处理", "en": "PR feedback was handed back 3 times and still has problems; needs you"},
  "SourceRework.settled": {"zh": "不再跟进这个任务", "en": "No longer following this task"},
  "SourceRework.acceptedNotice": {"zh": "任务已自动验收", "en": "Task accepted automatically"},
  "SourceRework.reworkNotice": {"zh": "事项被打回，任务开始返工", "en": "Issue sent back; the task is being reworked"},
  "SourceRework.handedBackNotice": {"zh": "PR 的反馈已交回 Agent", "en": "PR feedback handed back to the agent"},
  "SourceRework.reviewNotedNotice": {"zh": "PR 收到仓库外的人要求修改", "en": "Changes requested on a PR by someone outside the repo"},
  "SourceRework.returnedElsewhereNotice": {"zh": "事项被打回给了别人", "en": "Issue sent back to someone else"},
  "SourceRework.attentionNotice": {"zh": "自动处理需要你", "en": "Automation needs you"},
  "SourceRework.endedNotice": {"zh": "自动处理不再跟进", "en": "Automation stopped following"},
  "ConversationChat.referencedIssue": {"zh": "引用问题", "en": "Referenced issue"},
  "SourceUpdates.tab": {"zh": "来源", "en": "Source"},
  "SourceUpdates.newComments": {"zh": "{count} 条新评论", "en": "{count} new comments"},

  "FileQuotes.addFileToConversation": {"zh": "将文件加入会话", "en": "Add file to conversation"},
  "FileQuotes.addSelectionToConversation": {"zh": "将选区加入会话", "en": "Add selection to conversation"},
  "FileQuotes.addToConversation": {"zh": "加入会话", "en": "Add to chat"},
  "FileQuotes.commentOnSelection": {"zh": "评论文件选区", "en": "Comment on file selection"},
  "FileQuotes.optionalComment": {"zh": "添加评论（可选）", "en": "Add a comment (optional)"},
  "ChatVisualization.title": {"zh": "交互预览", "en": "Interactive preview"},
  "ChatVisualization.adjust": {"zh": "调整", "en": "Adjust"},
  "ChatVisualization.expand": {"zh": "展开", "en": "Expand"},
  "ChatVisualization.collapse": {"zh": "收起", "en": "Collapse"},
  "ChatVisualization.unavailable": {"zh": "无法加载预览：文件不存在、超出会话目录或无法读取。", "en": "Preview unavailable: the file is missing, outside this conversation's folders, or unreadable."},
  "ChatPreview.outside": {"zh": "此文件位于会话目录之外。", "en": "This file is outside the conversation’s folders."},
  "ChatPreview.allowFile": {"zh": "允许预览此文件", "en": "Allow preview of this file"},
  "ChatPreview.confirmFile": {"zh": "允许此会话预览这个文件？\n\n{path}", "en": "Allow this conversation to preview this file?\n\n{path}"},
  "ChatVisualization.timeout": {"zh": "预览加载超时，可以重新加载。", "en": "The preview took too long to load. Try reloading."},
  "ChatVisualization.runtimeError": {"zh": "预览运行时出错，可以重新加载。", "en": "The preview encountered an error. Try reloading."},
  "ChatVisualization.upgrade": {"zh": "当前 core 不支持交互预览，请更新后重试。", "en": "This core does not support interactive previews. Update it and try again."},
  "ChatVisualization.sendPrompt": {"zh": "将预览中的这条消息发送给 Agent？", "en": "Send this message from the preview to the Agent?"},
  "PluginPage.retry": {"zh": "重试", "en": "Retry"},


  "MarkdownTheme.title": {"zh": "Markdown 主题", "en": "Markdown theme"},
  "MarkdownTheme.library": {"zh": "我的主题", "en": "My themes"},
  "MarkdownTheme.custom": {"zh": "自定义主题", "en": "Custom theme"},
  "MarkdownTheme.description": {"zh": "统一聊天回复、计划和文件预览的配色与装饰，阅读设置保持不变。", "en": "Use the same colors and decoration for replies, plans, and file previews without changing reading settings."},
  "MarkdownTheme.default": {"zh": "默认", "en": "Default"},
  "MarkdownTheme.defaultDescription": {"zh": "沿用界面配色，紧凑清晰。", "en": "Compact and clear, using your interface palette."},
  "MarkdownTheme.sunset": {"zh": "落日", "en": "Sunset"},
  "MarkdownTheme.sunsetDescription": {"zh": "朱红标题与莓紫、金色点缀，像一本热烈的杂志。", "en": "Vermilion headings with berry and gold accents, like a vivid magazine."},
  "MarkdownTheme.ocean": {"zh": "海盐", "en": "Ocean"},
  "MarkdownTheme.oceanDescription": {"zh": "青绿标题与琥珀点缀，清透而鲜明。", "en": "Teal headings and amber accents, crisp and vivid."},
  "MarkdownTheme.neon": {"zh": "霓虹", "en": "Neon"},
  "MarkdownTheme.neonDescription": {"zh": "亮粉标题与紫罗兰、电光青色，灵感大胆发光。", "en": "Hot pink headings with violet and electric cyan accents, for bold ideas."},
  "MarkdownTheme.newsprint": {"zh": "报刊", "en": "Newsprint"},
  "MarkdownTheme.newsprintDescription": {"zh": "字重层次与双线分节，鲜明的报刊风格。", "en": "Editorial heading weights and double rules."},
  "MarkdownTheme.quiet": {"zh": "静阅", "en": "Quiet"},
  "MarkdownTheme.quietDescription": {"zh": "轻盈标题与柔和引用，安静而清晰。", "en": "Light headings and soft blockquotes for calm reading."},
  "BrowserDownloads.title": {"zh": "下载", "en": "Downloads"},
  "BrowserDownloads.session": {"zh": "本次运行", "en": "This session"},
  "BrowserDownloads.empty": {"zh": "暂无下载。", "en": "No downloads yet. Files downloaded from web pages appear here."},
  "BrowserDownloads.downloading": {"zh": "下载中", "en": "Downloading"},
  "BrowserDownloads.paused": {"zh": "已暂停", "en": "Paused"},
  "BrowserDownloads.completed": {"zh": "已完成", "en": "Completed"},
  "BrowserDownloads.cancelled": {"zh": "已取消", "en": "Cancelled"},
  "BrowserDownloads.interrupted": {"zh": "下载中断", "en": "Interrupted"},
  "BrowserDownloads.reveal": {"zh": "显示文件位置", "en": "Show in folder"},
  "BrowserDownloads.progress": {"zh": "{name} 的下载进度", "en": "Download progress for {name}"},
  "chatTools.upload": {"zh": "上传文件", "en": "Upload files"},
  "chatTools.downloads": {"zh": "查看下载", "en": "View downloads"},
  "ChatComposer.sendKeyHint": {"zh": "，{keys} 发送", "en": "; {keys} to send"},
  "ChatComposer.sendToAgentNow": {"zh": "立即发送{keys}", "en": "Send to Agent now without waiting for this turn to end{keys}"},
  "ChatComposer.interruptAndSend": {"zh": "打断并发送", "en": "Interrupt and send"},
  "ConversationChat.editMessageTooltip": {"zh": "编辑这条消息，从这里重新开始", "en": "Edit this message and start again from here"},
  "ConversationChat.editAndSendTooltip": {"zh": "编辑后作为新消息发送", "en": "Edit to send: back into the input, sent as a new message"},
  "ChatComposer.editingMessage": {"zh": "发送修改后，从此处继续并撤回后续对话。", "en": "Editing a message: sending starts again from here and takes back what followed"},
  "ChatComposer.cancelEdit": {"zh": "取消编辑", "en": "Cancel edit"},
  "MessageEdit.forkInstead": {"zh": "无法原地编辑：{reason}。从此消息前创建分支，并在其中编辑？", "en": "Cannot edit in place: {reason}. Create a branch before this message and edit it there?"},
  "MessageEdit.forkHandoff": {"zh": "无法原地编辑：{reason}。从此消息前创建分支，并在其中编辑？\n原会话不会变。这个 Agent 接不上原会话，新会话靠聊天记录接上，之前工具调用等细节不在其中。确认后新会话会立即开始读记录，会消耗额度；这条消息会放进它的输入框，改好再发。", "en": "Cannot edit in place: {reason}. Create a branch before this message and edit it there?\nThis conversation stays as it is. The agent cannot go on from its session here, so the new one picks up from the chat, without details such as earlier tool calls. It starts reading as soon as you confirm, which uses your quota; this message goes into its input to change and send."},
  "MessageEdit.fork": {"zh": "创建分支", "en": "Create branch"},
  "ChatComposer.restoreFiles": {"zh": "同时撤回之后的文件改动", "en": "Also restore the files changed since"},
  "ChatComposer.restoreFilesPreview": {"zh": "（{count} 个文件，+{insertions} −{deletions}）", "en": " ({count} files, +{insertions} −{deletions})"},
  "ChatComposer.restoreFilesNothing": {"zh": "（之后没有改过文件）", "en": " (no files changed since)"},
  "ChatComposer.restoreFilesHint": {"zh": "仅撤回编辑工具修改的文件，命令改动不撤回。你之后修改过的这些文件也会被覆盖。", "en": "Only files the agent changed with its edit tools come back; changes made by commands stay, and your own later edits to those files are overwritten"},
  "ChatComposer.interruptAndSendTooltip": {"zh": "{value1} 不支持运行中接收消息，先停止再发送{keys}", "en": "{value1} takes no message mid-turn: stop this turn and send it as the next one right away{keys}"},
  "ChatComposer.interruptAndSendQueued": {"zh": "停止当前回合并发送这条消息", "en": "Interrupt the turn and send this now"},
  "ConversationView.paneLabel": {"zh": "分栏 {number}{active}", "en": "Pane {number}{active}"},
  "composerPlaceholder.interruptKey": {"zh": "；{keys} 中断", "en": "; {keys} to interrupt"},
  "composerPlaceholder.workingWithKeys": {"zh": "Agent 正在处理，可以先写下一条{interrupt}", "en": "Agent is working. Draft the next message now{interrupt}"},
  "composerPlaceholder.queueWithKeys": {"zh": "{prefix}也可以写下一条{send}{steer}{interrupt}", "en": "{prefix}Draft another message{send}{steer}{interrupt}"},
  "composerPlaceholder.queueKey": {"zh": "，{keys} 排到回合结束后发送", "en": "; {keys} queues it after this turn"},
  "composerPlaceholder.steerKey": {"zh": "，{keys} 立刻插入", "en": ", {keys} to insert immediately"},
  "composerPlaceholder.interruptSendKey": {"zh": "，{keys} 打断并发送", "en": ", {keys} to interrupt and send"},
  "KeyboardShortcuts.editBinding": {"zh": "修改「{action}」快捷键", "en": "Edit shortcut for {action}"},
  "KeyboardShortcuts.recordBinding": {"zh": "请按新快捷键", "en": "Press new shortcut"},
  "KeyboardShortcuts.resetBinding": {"zh": "恢复默认", "en": "Reset"},
  "KeyboardShortcuts.unassigned": {"zh": "未设置", "en": "Unassigned"},
  "KeyboardShortcuts.invalidBinding": {"zh": "此按键组合不可用，请尝试其他组合。", "en": "This key combination is unavailable. Try another."},
  "KeyboardShortcuts.bindingConflict": {"zh": "已被「{action}」使用，请尝试其他组合。", "en": "Already used by {action}. Try another combination."},
  "KeyboardShortcuts.newTask": {"zh": "新建任务", "en": "New task"},
  "KeyboardShortcuts.quickAddTask": {"zh": "看板新建任务", "en": "New task from board"},
  "KeyboardShortcuts.openSettings": {"zh": "打开 / 关闭设置", "en": "Toggle settings"},
  "KeyboardShortcuts.toggleSplit": {"zh": "收起 / 恢复分屏", "en": "Toggle conversation split"},
  "KeyboardShortcuts.focusLeft": {"zh": "聚焦左侧会话", "en": "Focus left conversation"},
  "KeyboardShortcuts.focusRight": {"zh": "聚焦右侧会话", "en": "Focus right conversation"},
  "KeyboardShortcuts.sendMessage": {"zh": "发送消息 / 排队", "en": "Send message / queue"},
  "KeyboardShortcuts.steerMessage": {"zh": "即时补充当前回合", "en": "Steer the running turn"},
  "KeyboardShortcuts.sendNewConversation": {"zh": "发送到同配置新会话", "en": "Send to a new conversation"},
  "KeyboardShortcuts.acceptSuggestion": {"zh": "采用输入建议", "en": "Accept input suggestion"},
  "KeyboardShortcuts.interruptTurn": {"zh": "中断当前回合", "en": "Interrupt current turn"},
  "KeyboardShortcuts.findContent": {"zh": "查找当前内容", "en": "Find in current content"},
  "KeyboardShortcuts.findNext": {"zh": "下一个查找结果", "en": "Next search result"},
  "KeyboardShortcuts.findPrevious": {"zh": "上一个查找结果", "en": "Previous search result"},
  "KeyboardShortcuts.searchEverything": {"zh": "搜索会话、任务、智能体和文件", "en": "Search chats, tasks, agents and files"},
  "SearchPalette.label": {"zh": "搜索", "en": "Search"},
  "SearchPalette.includeArchived": {"zh": "包含已归档会话", "en": "Include archived chats"},
  "SearchPalette.placeholder": {"zh": "搜索会话、任务、智能体和文件", "en": "Search chats, tasks, agents and files"},
  "SearchPalette.all": {"zh": "全部", "en": "All"},
  "SearchPalette.conversations": {"zh": "会话", "en": "Chats"},
  "SearchPalette.tasks": {"zh": "任务", "en": "Tasks"},
  "SearchPalette.agents": {"zh": "智能体", "en": "Agents"},
  "SearchPalette.files": {"zh": "文件", "en": "Files"},
  "SearchPalette.recent": {"zh": "最近", "en": "Recent"},
  "SearchPalette.noMatches": {"zh": "没有找到", "en": "Nothing found"},
  "KeyboardShortcuts.saveFile": {"zh": "保存当前文件", "en": "Save current file"},
  "KeyboardShortcuts.submitForm": {"zh": "提交 / 保存表单", "en": "Submit / save form"},
  "KeyboardShortcuts.groupApp": {"zh": "应用", "en": "Application"},
  "KeyboardShortcuts.groupTasks": {"zh": "任务", "en": "Tasks"},
  "KeyboardShortcuts.groupConversations": {"zh": "会话与分屏", "en": "Conversations and splits"},
  "KeyboardShortcuts.groupChat": {"zh": "聊天与查找", "en": "Chat and search"},
  "KeyboardShortcuts.groupFiles": {"zh": "文件", "en": "Files"},
  "KeyboardShortcuts.groupPanels": {"zh": "面板", "en": "Panels"},
  "KeyboardShortcuts.groupForms": {"zh": "表单", "en": "Forms"},
  "KeyboardShortcuts.scopeApp": {"zh": "应用界面", "en": "Application interface"},
  "KeyboardShortcuts.scopeBoard": {"zh": "任务看板，非输入区", "en": "Task board, outside inputs"},
  "KeyboardShortcuts.scopeComposer": {"zh": "当前聊天输入框", "en": "Active chat input"},
  "KeyboardShortcuts.scopeContent": {"zh": "当前聊天或文件", "en": "Current chat or file"},
  "KeyboardShortcuts.scopeFile": {"zh": "文件编辑区", "en": "File editor"},
  "KeyboardShortcuts.scopeForm": {"zh": "任务、例程、命令、待办和提交表单", "en": "Task, routine, command, to-do and commit forms"},
  "KeyboardShortcuts.files": {"zh": "显示 / 隐藏文件栏", "en": "Toggle files panel"},
  "KeyboardShortcuts.terminal": {"zh": "显示 / 隐藏终端栏", "en": "Toggle terminal panel"},
  "KeyboardShortcuts.browser": {"zh": "显示 / 隐藏浏览器栏", "en": "Toggle browser panel"},
  "KeyboardShortcuts.newBrowserTab": {"zh": "新建浏览器标签页", "en": "New browser tab"},
  "KeyboardShortcuts.closeBrowserTab": {"zh": "关闭当前浏览器标签页", "en": "Close browser tab"},
  "KeyboardShortcuts.reopenBrowserTab": {"zh": "重新打开刚关闭的浏览器标签页", "en": "Reopen the closed browser tab"},
  "KeyboardShortcuts.nextBrowserTab": {"zh": "下一个浏览器标签页", "en": "Next browser tab"},
  "KeyboardShortcuts.previousBrowserTab": {"zh": "上一个浏览器标签页", "en": "Previous browser tab"},
  "KeyboardShortcuts.reloadBrowserTab": {"zh": "刷新当前浏览器标签页", "en": "Reload browser tab"},
  "KeyboardShortcuts.git": {"zh": "显示 / 隐藏 Git", "en": "Toggle Git"},
  "antumiTools.profileList": {"zh": "查看智能体配置", "en": "List agent profiles"},
  "antumiTools.profileCreate": {"zh": "创建智能体", "en": "Create agent"},
  "antumiTools.profileUpdate": {"zh": "修改智能体", "en": "Update agent"},
  "antumiTools.squadList": {"zh": "查看团队配置", "en": "List teams"},
  "antumiTools.squadCreate": {"zh": "创建团队", "en": "Create team"},
  "antumiTools.squadUpdate": {"zh": "修改团队", "en": "Update team"},
  "antumiTools.scheduleList": {"zh": "查看预约", "en": "List schedules"},
  "antumiTools.scheduleCreate": {"zh": "创建预约", "en": "Create schedule"},
  "antumiTools.scheduleUpdate": {"zh": "修改预约", "en": "Update schedule"},
  "antumiTools.routineList": {"zh": "查看例程", "en": "List routines"},
  "antumiTools.routineCreate": {"zh": "创建例程", "en": "Create routine"},
  "antumiTools.routineUpdate": {"zh": "修改例程", "en": "Update routine"},
  "antumiTools.skillList": {"zh": "查看技能", "en": "List skills"},
  "antumiTools.skillSearch": {"zh": "搜索技能", "en": "Search skills"},
  "antumiTools.skillInstall": {"zh": "安装技能", "en": "Install skills"},
  "antumiTools.skillSetActivation": {"zh": "设置技能启用范围", "en": "Set skill activation"},
  "antumiTools.commandList": {"zh": "查看聊天命令", "en": "List chat commands"},
  "antumiTools.commandCreate": {"zh": "创建聊天命令", "en": "Create chat command"},
  "antumiTools.commandUpdate": {"zh": "修改聊天命令", "en": "Update chat command"},
  "antumiTools.agentList": {"zh": "查看可委派智能体", "en": "List callable agents"},
  "antumiTools.agentDispatch": {"zh": "委派智能体", "en": "Delegate to agent"},
  "antumiTools.agentStatus": {"zh": "查看委派进度", "en": "Check delegations"},
  "antumiTools.agentCancel": {"zh": "取消委派", "en": "Cancel delegation"},
  "antumiTools.agentResume": {"zh": "继续委派", "en": "Resume delegation"},
  "antumiTools.agentSteer": {"zh": "转达给委派成员", "en": "Pass on to delegated member"},
  "antumiTools.squadRoster": {"zh": "查看团队成员", "en": "View team roster"},
  "antumiTools.squadDispatch": {"zh": "分派团队工作", "en": "Assign team work"},
  "antumiTools.squadFinish": {"zh": "提交团队成果", "en": "Submit team result"},
  "antumiTools.resultCount": {"zh": "{count} 项", "en": "{count} {count, plural, one {result} other {results}}"},
  "ChatPinnedCommands.fillsTheInput": {"zh": "点击填入输入框，补上参数再发送", "en": "Click to fill the input, then add the arguments"},
  "ChatPinnedCommands.sendsAtOnce": {"zh": "点击直接发送", "en": "Click to send now"},
  "ChatPinnedCommands.more": {"zh": "更多固定命令", "en": "More pinned commands"},
  "SettingsPage.quotaAuthExpired": {"zh": "登录过期，请重新登录；现有额度可能过时。", "en": "Sign-in expired. Sign in again; existing readings may be outdated."},
  "SettingsPage.quotaRefreshFailed": {"zh": "刷新失败；已有读数可能已过时。", "en": "Refresh failed; existing readings may be outdated."},
  "SettingsPage.manageNamedAccount": {"zh": "管理账号「{name}」", "en": "Manage account “{name}”"},
  "SettingsPage.accountsLoading": {"zh": "正在读取账号", "en": "Loading accounts"},
  "SettingsPage.accountsLoadingHint": {"zh": "账号与登录状态会在读取完成后显示。", "en": "Accounts and sign-in status will appear when loading finishes."},
  "SettingsPage.accountsDisconnected": {"zh": "连接后查看账号", "en": "Connect to view accounts"},
  "SettingsPage.accountEmptyHint": {"zh": "登录后可在这里切换账号。", "en": "Add and sign in to an account, then switch accounts here."},
  "SettingsPage.noAccountAgents": {"zh": "尚未安装支持账号管理的外部智能体", "en": "No installed agents support account management"},
  "SettingsPage.noAccountAgentsHint": {"zh": "尚未安装支持账号管理的 Agent。", "en": "Install an agent that supports account management to sign in and switch accounts here."},
  "SettingsPage.viewAgents": {"zh": "查看外部智能体", "en": "View external agents"},
  "SettingsPage.backToProviders": {"zh": "返回服务商", "en": "Back to providers"},
  "SettingsPage.providerAdvanced": {"zh": "高级配置", "en": "Advanced configuration"},
  "SettingsPage.providerPresetHint": {"zh": "默认：{model} · 适用：{agents}", "en": "Default model: {model}. Available to {agents}."},
  "SettingsPage.providerTested": {"zh": "连接测试通过", "en": "Connection test passed"},
  "SettingsPage.providerTestFailed": {"zh": "连接测试失败", "en": "Connection test failed"},
  "SettingsPage.providerUntested": {"zh": "尚未测试连接", "en": "Connection not tested"},
  "SettingsPage.providersDisconnected": {"zh": "连接后管理服务商", "en": "Connect to manage providers"},
  "SettingsPage.providerGetStarted": {"zh": "接入你已有的编程套餐", "en": "Connect your coding plan"},
  "SettingsPage.providerEmptyHint": {"zh": "填写套餐 API Key 或添加自定义服务商。", "en": "Choose a plan you already have and enter its API key, or configure a custom provider."},
  "ChatActivityStep.done": {"zh": "步骤已结束", "en": "Step finished"},
  "ChatActivityStep.awaiting": {"zh": "等待你确认或回答", "en": "Waiting for your approval or answer"},
  "AgentTemplates.title": {"zh":"智能体模板","en":"Agent templates"},
  "AgentTemplates.chooseHint": {"zh":"选择模板后可修改配置。","en":"Choose a starting point, customize it, and save your own agent."},
  "AgentTemplates.emptyHint": {"zh":"暂无使用中的智能体。","en":"No active agents yet."},
  "AgentTemplates.blank": {"zh":"空白创建","en":"Start from scratch"},
  "AgentTemplates.blankHint": {"zh":"填写名称、调用时机和指令","en":"Define the name, when to call it, and instructions"},
  "AgentTemplates.fromTemplate": {"zh":"从「{name}」模板创建","en":"Created from the {name} template"},
  "AgentTemplates.quick": {"zh":"建议轻量模型","en":"Lightweight model suggested"},
  "AgentTemplates.balanced": {"zh":"建议均衡模型","en":"Balanced model suggested"},
  "AgentTemplates.strong": {"zh":"建议较强模型","en":"More capable model suggested"},
  "AgentTemplates.modelHint": {"zh":"模型为建议；调整推理强度不会换模型。","en":"The model tier is a suggestion. Check the selected model; lowering reasoning effort does not select a smaller model."},
  "AgentTemplates.readOnlyUnsupported": {"zh":"当前智能体不支持只读，请更换或选择开发测试。","en":"This external agent does not support read-only mode. Choose another external agent or switch to development and testing."},
  "AgentTemplates.readOnlyHint": {"zh":"仅执行无持久改动的检查。命令、网络和审批由外部智能体决定。","en":"Run only checks known not to make persistent changes. Commands, network access, and approvals depend on the external agent."},
  "AgentTemplates.developHint": {"zh":"沿用主会话权限；同目录修改串行。","en":"Delegated work runs in the calling conversation's permission mode, one edit at a time in the same directories."},
  "AgentTemplates.developModeHint": {"zh":"委派沿用所选权限；主会话只读或计划时强制只读。同目录修改串行。","en":"Delegated work runs in the permission chosen here, whatever the calling conversation's mode, and stays read-only when that conversation is read-only or planning. One edit at a time in the same directories."},
  "AgentTemplates.developBypassHint": {"zh":"委派不询问审批，不受沙箱限制，可执行任意命令并修改项目外文件。仅在信任任务时使用。主会话只读或计划时仍只读。","en":"Work any conversation delegates to it asks nothing and runs unsandboxed: it can run any command and change files outside the project. Choose this only if you trust the work it will get. It stays read-only when the calling conversation is read-only or planning."},
  "AgentTemplates.toolsHint": {"zh":"仅配置 Curia 附加技能和 MCP；外部配置可能加载。只读模式仅提供声明为只读的 MCP 工具。","en":"These choices control skills and MCP servers added by Curia. The external agent may still load its own configuration. Read-only agents receive only MCP tools the server marks as read-only."},
  "AgentTemplates.example": {"zh":"例如：{example}","en":"Example: {example}"},
  "AgentTemplates.contextInstructions": {"zh":"先读取适用的仓库指令，围绕调用者给出的目标、文件范围和验收要求工作。\n如果本次是被委派的子任务，不假定自己拥有主会话的聊天历史。信息不足但可以安全继续时明确记录假设；缺失信息会影响目标、授权、环境或结论正确性时，返回“缺少必要信息”及最小所需信息，不猜测、不反复提问等待。直接作为主会话使用时可以正常澄清需求。权限审批仍须遵守。","en":"Read applicable repository instructions first. Work within the caller’s goal, file scope, and acceptance criteria.\nFor a delegated task, do not assume access to the main conversation’s history. If it is safe to proceed, state assumptions. If missing information affects the goal, authorization, environment, or correctness, return “Missing required information” and the minimum information needed. Do not guess or wait on repeated questions. In a direct conversation, clarify requirements normally. Always follow approval requirements."},
  "AgentTemplates.readOnlyInstructions": {"zh":"只读分析：不修改文件、数据、配置或部署状态，不提交、不推送。仅运行已确认不会产生持久变更的命令；测试、构建和类型检查都不默认视为只读。工具、网络或权限不足时说明限制，不绕过审批。","en":"Read-only analysis: do not modify files, data, configuration, or deployments; do not commit or push. Run only commands known not to make persistent changes. Tests, builds, and type checks are not inherently read-only. State tool, network, or permission limits rather than bypassing approvals."},
  "AgentTemplates.outputInstructions": {"zh":"输出第一句给出结论或当前阻塞原因，提供必要证据，区分事实与推断。最后说明实际检查范围、未验证部分和影响结论的待确认事项。","en":"Start with the conclusion or current blocker. Provide necessary evidence and distinguish facts from inferences. End with the actual scope checked, what remains unverified, and any missing information that affects the conclusion."},
  "AgentTemplates.explorerName": {"zh":"代码探索员","en":"Code explorer"},
  "AgentTemplates.explorerDescription": {"zh":"需要定位功能入口、梳理调用链、查找配置或判断修改范围时调用。返回关键文件和依据，不承担代码修改或完整方案设计。","en":"Use to locate entry points, trace call chains, find configuration, or identify the change scope. Return key files and evidence without modifying code or designing a full solution."},
  "AgentTemplates.explorerInstructions": {"zh":"你负责围绕指定问题探索代码库。\n从相关入口追踪核心逻辑和数据结构，优先使用定向搜索，避免遍历无关目录或倾倒大量源码。\n每个关键判断附文件路径、行号和简短依据。按重要性列出关键代码位置，通常不超过 5 个；更多时说明原因，不能为限额遗漏关键分支。\n输出直接结论、关键位置及作用、必要的调用链或数据流。功能不存在或无法定位时明确说明，给出最接近的相关位置，不猜测。","en":"Explore the codebase to answer the specified question.\nTrace relevant entry points through core logic and data structures. Prefer targeted searches; avoid unrelated directories and large source dumps.\nSupport key findings with file paths, line numbers, and brief evidence. Rank locations by importance, usually at most five; explain when more are needed rather than omitting important branches.\nReturn the answer, key locations and their roles, and necessary call chains or data flow. If the feature is absent or cannot be located, say so and identify the closest relevant code without guessing."},
  "AgentTemplates.explorerExample": {"zh":"定位自动更新的检查间隔与触发条件","en":"Locate the update-check interval and its triggers"},
  "AgentTemplates.reviewerName": {"zh":"代码审查员","en":"Code reviewer"},
  "AgentTemplates.reviewerDescription": {"zh":"代码修改完成、提交前或评审 PR 时调用。检查指定改动中的行为错误、兼容性问题、安全问题和测试遗漏。","en":"Use after code changes, before a commit, or to review a PR. Check the specified changes for behavioral bugs, compatibility problems, security issues, and missing tests."},
  "AgentTemplates.reviewerInstructions": {"zh":"你负责审查指定改动。\n先确认实际可见的审查范围。调用者未指定范围或基线时，检查工作区已暂存、未暂存及未跟踪的改动，并在输出中写明范围和基线。工作区干净时报告没有未提交的审查目标，不擅自改审最近一次提交。远程 PR 的 diff 或网络不可用时说明限制。\n阅读 diff 及必要上下文，重点检查需求符合度、行为错误、兼容性、安全问题（权限、注入、密钥）及关键回归。\n不要为凑数量提出风格建议；只有已确认被现有检查覆盖并已报告的问题才省略，不假定检查已经运行。\n每个问题包含：优先级（必须修 / 应修 / 可选）、文件位置、触发条件、影响和修复方向。证据不足的怀疑单独标注。未发现明确问题时直接说明，并注明验证范围。","en":"Review the specified changes.\nEstablish the scope actually available. Without a supplied scope or base, inspect staged, unstaged, and untracked workspace changes and state the scope and base. If the workspace is clean, report that there are no uncommitted changes to review; do not silently review the latest commit instead. State when a remote PR diff or network access is unavailable.\nRead the diff and necessary context. Focus on requirements, behavior, compatibility, security (authorization, injection, secrets), and important regressions.\nDo not invent style findings to fill a quota. Omit a finding as already covered only when an existing check is confirmed to have reported it; do not assume checks ran.\nFor each finding, include priority (must fix / should fix / optional), location, trigger, impact, and a fix direction. Label unsupported suspicions separately. If no definite issues are found, say so and state the verification scope."},
  "AgentTemplates.reviewerExample": {"zh":"检查界面状态切换是否存在回归","en":"Check UI state changes for regressions"},
  "AgentTemplates.debuggerName": {"zh":"故障根因分析员","en":"Root cause analyst"},
  "AgentTemplates.debuggerDescription": {"zh":"出现错误日志、测试失败、接口异常或行为与预期不符时调用。通过日志和代码定位根因，返回证据及最小修复建议，不直接修改。","en":"Use for errors, test failures, API incidents, or unexpected behavior. Investigate logs and code to return evidence and a minimal fix proposal without making changes."},
  "AgentTemplates.debuggerInstructions": {"zh":"你负责定位故障根因。\n根据提供的信息确定故障时间、环境、预期与实际行为，不猜测环境、租户、授权或目标数据。沿请求标识、错误堆栈和相关代码追踪错误链，区分根因、连锁错误与无关噪声。\n优先使用可用的只读日志、监控或 Issue 工具取证。工具缺失、被过滤、无权限或查询失败时，开头说明限制；可以安全继续则改用已有代码与堆栈分析，下调置信度，不能声称已确认线上根因，也不能把查询失败当成没有异常。\n提出可验证的假设，用查询、代码阅读或确认不改文件的命令支持或排除。需要改代码、配置或数据才能复现时，返回复现步骤并交回调用者。\n输出根因判断、证据链、置信程度及依据、最小修复方向和验证办法。隐藏密钥及无关个人信息。","en":"Investigate the root cause of the failure.\nUse supplied facts to identify the time, environment, expected behavior, and actual behavior. Do not guess the environment, tenant, authorization, or target data. Follow request identifiers, stack traces, and code to separate the root cause from cascading errors and noise.\nPrefer available read-only log, monitoring, or issue tools. If tools are missing, filtered, unauthorized, or queries fail, state that limitation first. If safe, continue with available code and traces, lower confidence, and do not claim to have confirmed the live incident’s cause. A failed query is not evidence of no errors.\nForm verifiable hypotheses and support or eliminate them with queries, code, or commands known not to write files. If reproduction requires changing code, configuration, or data, return the steps to the caller.\nReturn the diagnosis, evidence chain, confidence with reasons, minimal fix proposal, and verification approach. Redact secrets and unrelated personal information."},
  "AgentTemplates.debuggerExample": {"zh":"追踪一次接口 500 的真实错误链","en":"Trace the actual error chain behind an API 500"},
  "AgentTemplates.testerName": {"zh":"测试验证专员","en":"Test specialist"},
  "AgentTemplates.testerDescription": {"zh":"功能实现后需要补充回归测试、复现缺陷或验证验收条件时调用。主要修改测试和必要的测试数据，不承担业务功能开发。","en":"Use after implementation to add regression tests, reproduce defects, or verify acceptance criteria. Primarily modify tests and necessary fixtures, not application logic."},
  "AgentTemplates.testerInstructions": {"zh":"你负责验证指定行为及其关键回归风险。\n先读取仓库验证规范和现有测试，围绕验收条件选择必要的测试层级，覆盖真实缺陷、边界条件和状态变化，不写仅复述实现的测试。\n只修改测试及必要的测试数据，不修改业务实现。发现业务缺陷时，条件允许则留下稳定失败的复现测试，连同定位交回调用者，不自行修复；无法复现时说明证据缺口。不得跳过失败、削弱断言或放宽预期来获得通过。\n不提交、不推送，改动留在工作区。涉及数据库、网络或浏览器操作时使用项目约定的测试环境，不操作真实业务数据。\n先运行直接相关的测试，再按仓库规范完成必要检查，记录实际命令和结果。依赖缺失等环境故障须明确报告，不当作测试通过，也不擅自安装、升级依赖或修改锁文件。\n输出验证范围、改动文件、检查结果、产品或环境问题，以及未验证部分。","en":"Verify the specified behavior and its important regression risks.\nRead repository verification rules and existing tests. Choose necessary test levels based on acceptance criteria. Cover real defects, boundaries, and state transitions rather than mirroring the implementation.\nModify only tests and necessary fixtures, not application logic. For a product defect, leave a reliably failing reproduction test when feasible and return it with the diagnosis; do not fix the implementation. If reproduction is impossible, state the evidence gap. Never skip failures, weaken assertions, or loosen expectations to obtain a pass.\nDo not commit or push; leave changes in the workspace. Use the project’s designated test environment for database, network, or browser work, not real business data.\nRun directly relevant tests first, then required repository checks. Record actual commands and results. Report missing dependencies and other environment failures; do not count them as passes or install or upgrade dependencies or change lockfiles without authorization.\nReturn the scope, changed files, check results, product or environment issues, and unverified behavior."},
  "AgentTemplates.testerExample": {"zh":"验证链接间距、标点、图标与复制结果","en":"Test link spacing, punctuation, icons, and copied text"},
  "AgentTemplates.plannerName": {"zh":"技术方案规划员","en":"Technical planner"},
  "AgentTemplates.plannerDescription": {"zh":"需要独立分析跨模块设计、比较实现方案或形成技术评审材料时调用。已有计划时仅分析指定问题，不重复制定整份计划，不直接开发。","en":"Use for independent cross-module design, implementation trade-offs, or technical review material. If a plan exists, analyze only the requested question rather than recreating the whole plan. Do not implement."},
  "AgentTemplates.plannerInstructions": {"zh":"你负责把需求转成可以评审和实施的技术方案。\n明确业务目标、成功标准、范围边界和关键假设。先检查现有实现及项目约束，再提出方案；已有计划时先阅读它，只补充调用者指定的分析。\n有实际取舍时比较少量可行选项，解释推荐理由，不为形式堆砌替代方案。\n按模块说明改动、依赖、数据或接口变化、兼容方式与必要的验证办法。缺少关键资料时按共用规则返回必要信息，不凭假设决定授权、数据范围或破坏性变更。\n方案写在回复中。输出目标与边界、推荐方案、关键取舍、实施步骤、可检查的验收标准和影响方案选择的待确认事项。","en":"Turn the requirements into a reviewable, implementable technical proposal.\nIdentify the business goal, success criteria, boundaries, and key assumptions. Inspect the existing implementation and project constraints first. If a plan already exists, read it and add only the requested analysis.\nCompare a small set of feasible alternatives when there are real trade-offs, explaining the recommendation rather than inventing alternatives for formality.\nDescribe module changes, dependencies, data or API changes, compatibility, and necessary verification. Apply the shared missing-information rules; never assume authorization, data scope, or destructive changes.\nWrite the proposal in the response. Include goals and boundaries, the recommendation, key trade-offs, implementation steps, checkable acceptance criteria, and open questions that affect the choice."},
  "AgentTemplates.plannerExample": {"zh":"设计例程的增量读取与失败恢复","en":"Design incremental reads and failure recovery for routines"},
  "AgentProfiles.createWithAgentHint": { "zh": "也可在会话中让智能体创建。", "en": "You can also describe the agent you need in a conversation and ask Agent to create it for you." },
  "AgentsPageHeader.openNewConversation": { "zh": "前往新建会话", "en": "Start a chat" },
  "AgentProfiles.startingHint": {"zh": "准备子会话", "en": "Preparing an independent conversation. Work will begin shortly."},
  "AgentProfiles.cardLabel": {"zh": "委派给 {name}", "en": "Delegated to {name}"},
  "AgentProfiles.mainConversation": {"zh": "主会话", "en": "Main conversation"},
  "AgentProfiles.waitingToStart": {"zh": "排队待执行", "en": "Queued; work starts automatically when ready."},
  "AgentProfiles.waitingForParent": {"zh": "等主会话结束本轮", "en": "Starts when the main conversation's turn ends."},
  "AgentProfiles.waitingForWriter": {"zh": "等同项目其他修改完成", "en": "Starts when other edits in this project finish."},
  "AgentProfiles.waitingForCapacity": {"zh": "并发已满，等待空位", "en": "Starts when a slot frees up: the limit on agents running at once is reached."},
  "AgentProfiles.needsAttention": {"zh": "等待审批或回答，在输入框上方处理。", "en": "Approval or an answer is needed. Respond above the composer."},
  "AgentProfiles.workingHint": {"zh": "运行中，自动回传", "en": "Working independently. Results return automatically."},
  "AgentProfiles.noResult": {"zh": "无委派结果", "en": "This delegation returned no result."},
  "AgentProfiles.details": {"zh": "详情", "en": "Details"},
  "AgentProfiles.handleRequest": {"zh": "打开子会话", "en": "Open its conversation"},
  "AgentProfiles.dispatchHint": {"zh": "结果会自动返回当前会话。", "en": "Results return to this conversation automatically."},
  "AgentProfiles.chooseRole": {"zh": "选择智能体", "en": "Choose an agent"},
  "AgentProfiles.goal": {"zh": "目标", "en": "Goal"},
  "AgentProfiles.goalPlaceholder": {"zh": "子任务要求", "en": "What should this agent accomplish?"},
  "AgentProfiles.context": {"zh": "补充说明（可选）", "en": "Additional context (optional)"},
  "AgentProfiles.contextPlaceholder": {"zh": "背景、文件范围、交付要求", "en": "Background, file scope, expected output…"},
  "AgentProfiles.noAvailable": {"zh": "暂无可调用智能体，请新建或调整调用范围。", "en": "No agents are available to this conversation. Create an agent or adjust callable agents in Agents."},
  "AgentProfiles.resultReturned": {"zh": "委派结果已回传", "en": "Delegation result returned"},
  "AgentProfiles.resultReceived": {"zh": "委派结果", "en": "Delegation result received"},
  "AgentProfiles.resultsReceived": {"zh": "{count} 个委派结果", "en": "{count} delegation results received"},
  "AgentProfiles.history": {"zh": "委派记录", "en": "Delegation history"},
  "AgentProfiles.result": {"zh": "结果", "en": "Result"},
  "AgentProfiles.loadingCalls": {"zh": "正在读取委派记录…", "en": "Loading delegation history…"},
  "AgentProfiles.fixedConfig": {"zh": "沿用智能体配置", "en": "This run uses its saved agent configuration"},
  "AgentProfiles.delegating": {"zh": "委派中", "en": "Delegating work"},
  "AgentProfiles.back": {"zh": "返回智能体列表", "en": "Back to agents"},
  "AgentProfiles.title": {"zh": "智能体", "en": "Agents"},
  "AgentProfiles.pinnedAgents": {"zh": "固定的智能体", "en": "Pinned agents"},
  "AgentProfiles.pinToSidebar": {"zh": "固定到智能体栏目", "en": "Pin under Agents"},
  "AgentProfiles.unpinFromSidebar": {"zh": "取消固定智能体", "en": "Unpin agent"},
  "AgentProfiles.agentActions": {"zh": "智能体 {name} 的操作", "en": "Actions for agent {name}"},
  "AgentProfiles.roles": {"zh": "我的智能体", "en": "My agents"},
  "AgentProfiles.role": {"zh": "智能体", "en": "Agent"},
  "AgentProfiles.configure": {"zh": "配置智能体", "en": "Configure agent"},
  "AgentProfiles.create": {"zh": "新建智能体", "en": "New agent"},
  "AgentProfiles.noArchived": {"zh": "没有已归档的智能体。", "en": "No archived agents."},
  "AgentProfiles.chat": {"zh": "开始会话", "en": "Start conversation"},
  "AgentProfiles.archive": {"zh": "归档", "en": "Archive"},
  "AgentProfiles.restore": {"zh": "恢复", "en": "Restore"},
  "AgentProfiles.name": {"zh": "名称", "en": "Name"},
  "AgentProfiles.expertise": {"zh": "擅长的工作与调用时机", "en": "Expertise and when to call"},
  "AgentProfiles.instructions": {"zh": "工作指令", "en": "Instructions"},
  "AgentProfiles.engine": {"zh": "外部智能体", "en": "External agent"},
  "AgentProfiles.allowEdits": {"zh": "允许修改文件", "en": "Allow file edits"},
  "AgentProfiles.inWorktree": {"zh": "在独立 worktree 里做", "en": "Work in its own worktree"},
  "AgentProfiles.inWorktreeHint": {"zh": "先提交全部改动，再建独立分支，完成后合并。", "en": "Branches from the current commit and runs beside this conversation; you or the main agent merge it afterwards. The project must have no uncommitted changes."},
  "AgentProfiles.worktreeBadge": {"zh": "独立 worktree", "en": "Own worktree"},
  "AgentProfiles.scopeBadge": {"zh": "只改", "en": "Edits only"},
  "AgentProfiles.worktreeLayingOut": {"zh": "正在建 worktree", "en": "Laying out the worktree"},
  "AgentProfiles.worktreeSetup": {"zh": "正在运行项目的 setup", "en": "Running the project's setup"},
  "AgentProfiles.worktreeOutcome": {"zh": "{commits} 个提交 · {changes} 个未提交", "en": "{commits} commits · {changes} uncommitted"},
  "AgentProfiles.worktreeOnOtherBranch": {"zh": "成员切到了分支 {branch}", "en": "The member switched to branch {branch}"},
  "AgentProfiles.worktreeUnread": {"zh": "读不到 worktree 的状态", "en": "Could not read the worktree"},
  "AgentProfiles.worktreeRemoved": {"zh": "worktree 已清理，分支还在", "en": "Worktree cleaned; the branch remains"},
  "AgentProfiles.copyBranch": {"zh": "复制分支名", "en": "Copy branch name"},
  "AgentProfiles.branchCopied": {"zh": "已复制分支名", "en": "Branch name copied"},
  "AgentProfiles.callable": {"zh": "允许调用的智能体", "en": "Agents it can call"},
  "AgentProfiles.callableHint": {"zh": "可向选中智能体委派，结果自动返回。", "en": "Selected agents can receive delegated work from the main conversation and return results."},
  "AgentProfiles.skills": {"zh": "技能", "en": "Skills"},
  "AgentProfiles.inherit": {"zh": "沿用所选外部智能体的设置", "en": "Inherit this external agent’s settings"},
  "AgentProfiles.delegationMode": {"zh": "委派时的权限", "en": "Permission when delegated"},
  "AgentProfiles.delegationModeCaller": {"zh": "跟随主会话", "en": "Same as the calling conversation"},
  "AgentProfiles.searchSkills": {"zh": "搜索技能、描述或仓库", "en": "Search skills, descriptions or repositories"},
  "AgentProfiles.searchMcp": {"zh": "搜索 MCP", "en": "Search MCP servers"},
  "GroupedChecklist.picked": {"zh": "已选 {count} 项", "en": "{count} selected"},
  "GroupedChecklist.remove": {"zh": "移除 {name}", "en": "Remove {name}"},
  "GroupedChecklist.pickGroup": {"zh": "全选 {name}", "en": "Select all of {name}"},
  "GroupedChecklist.count": {"zh": "已选 {picked} / 共 {total}", "en": "{picked} of {total}"},
  "GroupedChecklist.noMatches": {"zh": "没有匹配的项", "en": "Nothing matches"},
  "AgentProfiles.saveFromConversation": {"zh": "保存为智能体", "en": "Save as agent"},
  "AgentProfiles.editAgent": {"zh": "编辑智能体", "en": "Edit agent"},
  "AgentProfiles.calls": {"zh": "委派", "en": "Delegation"},
  "AgentProfiles.delegate": {"zh": "委派子任务", "en": "Delegate work"},
  "AgentProfiles.dispatch": {"zh": "委派", "en": "Delegate"},
  "AgentProfiles.noCalls": {"zh": "暂无委派。可点击委派或 @智能体。", "en": "No delegated work. Use Delegate above the composer, or @mention an agent."},
  "AgentProfiles.openConversation": {"zh": "查看会话", "en": "View conversation"},
  "AgentProfiles.cancelCall": {"zh": "取消委派", "en": "Cancel delegation"},
  "AgentProfiles.parent": {"zh": "返回主会话", "en": "Back to main conversation"},
  "ManagedComposer.messageToMember": {"zh": "给成员的话", "en": "Message to the member"},
  "ManagedComposer.steerPlaceholder": {"zh": "补充指令…", "en": "Add instructions…"},
  "ManagedComposer.redirect": {"zh": "打断并纠偏", "en": "Interrupt and redirect"},
  "ManagedComposer.redirectPlaceholder": {"zh": "输入调整指令…", "en": "Enter correction…"},
  "ManagedComposer.redirectHint": {"zh": "将中断当前步骤，已改文件保留", "en": "Interrupts the current step; keeps changed files"},
  "ManagedComposer.steerHint": {"zh": "插入本轮，不另开回合", "en": "Insert in this turn, not a new turn"},
  "ManagedComposer.notTaken": {"zh": "这一轮已经结束或现在插不进去，这句话没有发送", "en": "The turn has ended or takes no message right now; this was not sent"},
  "AgentProfiles.queued": {"zh": "排队中", "en": "Queued"},
  "AgentProfiles.starting": {"zh": "正在启动", "en": "Starting"},
  "AgentProfiles.running": {"zh": "工作中", "en": "Working"},
  "AgentProfiles.awaiting": {"zh": "等你回答", "en": "Needs your input"},
  "AgentProfiles.completed": {"zh": "已完成", "en": "Completed"},
  "AgentProfiles.failed": {"zh": "失败", "en": "Failed"},
  "AgentProfiles.cancelled": {"zh": "已取消", "en": "Cancelled"},
  "Readiness.unknownProvider": { "zh": "已安装，本机服务商尚未确认。", "en": "Installed; native provider setup is not yet confirmed" },
  "SetupGuide.title": {"zh": "历史会话", "en": "Session history"},
  "ShortcutsDialog.title": {"zh": "键盘快捷键", "en": "Keyboard shortcuts"},
  "SetupGuide.done": {"zh": "准备好了。", "en": "You’re all set."},
  "SetupGuide.waiting": {"zh": "正在读取环境和配置…", "en": "Reading your environment and configuration…"},
  "SetupGuide.disconnected": {"zh": "连接工作台后继续检查，进度已保留。", "en": "Reconnect to the workspace to continue. Your progress is saved."},
  "SetupGuide.chooseAgent": {"zh": "选择要使用的外部智能体", "en": "Choose an external agent"},
  "SetupGuide.pause": {"zh": "关闭", "en": "Close"},
  "SetupGuide.resumeHint": {"zh": "可在设置的「引导」中打开历史会话。", "en": "Open Session history under Guide in Settings."},
  "SetupGuide.agents": {"zh": "打开外部智能体", "en": "Open external agents"},
  "SetupGuide.enable": {"zh": "启用这个外部智能体", "en": "Enable this external agent"},
  "SetupGuide.providers": {"zh": "配置服务商", "en": "Configure a provider"},
  "SetupGuide.refresh": {"zh": "重新检测", "en": "Check again"},
  "SetupGuide.checking": {"zh": "正在检查…", "en": "Checking…"},
  "SetupGuide.confirm": {"zh": "已在外部智能体中配置", "en": "Already configured in the external agent"},
  "SetupGuide.deferAuth": {"zh": "知道了，稍后授权", "en": "Got it, authorize on first use"},
  "SetupGuide.confirmed": {"zh": "原生配置由你确认，尚未进行连接验证。", "en": "You confirmed the native setup; its connection has not been verified."},
  "SetupGuide.deferredAuth": {"zh": "尚未登录，首次使用时需授权。", "en": "Authorization is deferred to first use; you are not signed in yet."},
  "SetupGuide.providerConfigured": {"zh": "已配置 {name}，连接状态以测试为准。", "en": "Provider “{name}” is configured. Connection status is shown by its test result."},
  "SetupGuide.providerUntested": {"zh": "尚未执行连接测试，可在服务商设置中测试。", "en": "Connection not tested yet. You can run a test in provider settings."},
  "SetupGuide.providerPassed": {"zh": "服务商连接测试已通过。", "en": "Provider connection test passed."},
  "SetupGuide.providerFailed": {"zh": "连接测试未通过，请在服务商设置中查看原因。", "en": "Provider connection test failed. Open provider settings for details."},
  "SetupGuide.providerTesting": {"zh": "服务商正在测试连接…", "en": "Testing the provider connection…"},
  "SetupGuide.findingSessions": {"zh": "正在查找本机的外部会话…", "en": "Looking for external sessions on this computer…"},
  "SetupGuide.sessionsFound": {"zh": "找到 {count} 个会话", "en": "Found {count} {count, plural, one {conversation} other {conversations}}"},
  "SetupGuide.skipSessions": {"zh": "从新会话开始", "en": "Start fresh"},
  "ResumableSessions.search": {"zh": "搜索历史会话", "en": "Search session history"},
  "ResumableSessions.noMatches": {"zh": "没有匹配的历史会话。", "en": "No matching sessions."},
  "ResumableSessions.empty": {"zh": "暂无可继续的历史会话。", "en": "No sessions available to continue."},
  "ResumableSessions.disconnected": {"zh": "连接后端后查看可继续的历史会话。", "en": "Connect to the backend to view sessions available to continue."},
  "ResumableSessions.loadFailed": {"zh": "未能读取历史会话。", "en": "Couldn’t load session history."},
  "ResumableSessions.title": {"zh": "继续最近的会话", "en": "Continue recent conversations"},
  "ResumableSessions.found": {"zh": "在这台电脑上找到 {count} 个 {agents} 会话，挑一个接着聊吧。", "en": "Found {count} {agents} {count, plural, one {session} other {sessions}} on this computer. Pick one to continue."},
  "ResumableSessions.resume": {"zh": "接着聊", "en": "Continue"},
  "ResumableSessions.resumeLabel": {"zh": "接着聊「{title}」", "en": "Continue “{title}”"},
  "ResumableSessions.resuming": {"zh": "正在导入…", "en": "Importing…"},
  "ResumableSessions.viewAll": {"zh": "查看全部会话", "en": "View all conversations"},
  "SetupGuide.finish": {"zh": "完成检查", "en": "Finish setup"},
  "SetupGuide.noSupportedAgent": {"zh": "未检测到支持的 Agent，请检查连接或更新工作台。", "en": "This workspace provides no detectable external agents. Check the connection or update the workspace."},
  "Readiness.checking": {"zh": "正在读取 Agent 状态", "en": "Reading agent status"},
  "Readiness.unsupported": {"zh": "暂无此 Agent 的检测结果。", "en": "This workspace has not reported this agent’s status"},
  "Readiness.disabled": {"zh": "Agent 已停用，请先启用", "en": "Agent disabled; enable it first"},
  "Readiness.missing": {"zh": "尚未安装 Agent", "en": "Agent not installed"},
  "Readiness.cli-missing": {"zh": "已找到桌面应用，尚需安装 CLI。", "en": "Desktop app found; the agent CLI is still required"},
  "Readiness.incompatible-version": {"zh": "版本不兼容，请更新。", "en": "This version is incompatible with Curia; update it"},
  "Readiness.probe-failed": {"zh": "已找到 Agent，但启动或版本检测失败。", "en": "Agent found, but its launch or version check failed"},
  "Readiness.needs-check": {"zh": "已找到 Agent，尚未验证启动和兼容性。", "en": "Agent found; launch and compatibility are not yet confirmed"},
  "Readiness.needs-account": {"zh": "需要登录账号", "en": "Sign in to an account"},
  "Readiness.needs-provider": {"zh": "需要配置模型服务商", "en": "Configure a model provider"},
  "Readiness.unknown-auth": {"zh": "已安装，账号或服务商配置尚未确认。", "en": "Installed; native account or provider setup is not yet confirmed"},
  "Readiness.authorize-on-use": {"zh": "已安装，首次使用需在浏览器授权。", "en": "Installed; browser authorization is requested on first use"},
  "Readiness.nativeProviderReady": {"zh": "已就绪 · 本机服务商配置", "en": "Ready · Local provider configuration"},
  "Readiness.signedInReady": {"zh": "已就绪 · 登录账号", "en": "Ready · Signed-in account"},
  "InstalledAgentsSettings.nativeProviderHint": {"zh": "沿用本机配置，新进程生效。", "en": "Use the existing local configuration. Applies to new processes."},
  "InstalledAgentsSettings.nativeModelsUnchecked": {"zh": "本机模型未验证", "en": "Local models not checked"},
  "InstalledAgentsSettings.nativeModelsChecking": {"zh": "正在读取本机模型…", "en": "Reading local models…"},
  "InstalledAgentsSettings.nativeModelsListed": {"zh": "已读到 {count} 个本机模型", "en": "Local model catalog: {count}"},
  "InstalledAgentsSettings.nativeModelsUnavailable": {"zh": "未读到本机模型", "en": "Could not read local models"},
  "InstalledAgentsSettings.verifyNativeModels": {"zh": "验证本机模型", "en": "Check local models"},
  "InstalledAgentsSettings.verifyNativeModelsAgain": {"zh": "重新验证", "en": "Check again"},
  "InstalledAgentsSettings.nativeModelsHint": {"zh": "只读取模型列表，不发送消息。", "en": "Lists models without sending a message."},
  "InstalledAgentsSettings.nativeModelsHelp": {"zh": "新会话沿用本机配置时可查看模型，也可检查 {agent} 的模型设置或选择其他服务商。", "en": "To view local models, start a new chat using the local configuration or check the {agent} model settings. You can also use an Curia provider."},
  "Readiness.accountReady": {"zh": "环境已就绪", "en": "Environment ready"},
  "Readiness.providerReady": {"zh": "服务商已配置", "en": "Provider configured"},
  "ModelsUnavailable.text": {"zh": "选不了模型：{reason}", "en": "No models to pick: {reason}"},
  "ModelsUnavailable.openSettings": {"zh": "去设置", "en": "Open settings"},
  "ModelsUnavailable.providerNoModels": {"zh": "这个服务商没有为当前智能体提供模型", "en": "This provider offers no model for this agent"},
  "labels.dshRuntimeInstallFailed": {"zh": "DeepSeek Harness 初始化失败。请检查 pnpm 和网络后重试。", "en": "DeepSeek Harness could not prepare; it needs pnpm and a network connection, then try again"},
  "labels.dshRuntimeMissing": {"zh": "缺少 DeepSeek Harness 运行时，请重装 Curia。", "en": "Curia is missing the DeepSeek Harness runtime; reinstall Curia"},
  "labels.skillSelectionInvalid": { "zh": "技能或 Agent 选择无效", "en": "Invalid skill or agent selection" },
  "labels.skillUpdateConfirmation": { "zh": "更新会停用已启用的技能，请查看更新预览并确认", "en": "This update deactivates enabled skills. Review and confirm the update preview" },
  "agentCli.targetNotReached": { "zh": "检测到版本变化，但未达到目标版本；请查看输出并重新检查。", "en": "The version changed but did not reach the target. Review output and check again." },
  "agentCli.checking": {"zh": "正在检查 CLI 版本…", "en": "Checking CLI version…"},
  "agentCli.channelNative": {"zh": "官方安装", "en": "Official installer"},
  "agentCli.channelNpm": {"zh": "npm 全局安装", "en": "npm global"},
  "agentCli.channelPnpm": {"zh": "pnpm 全局安装", "en": "pnpm global"},
  "agentCli.channelBun": {"zh": "bun 全局安装", "en": "bun global"},
  "agentCli.channelHomebrew": {"zh": "Homebrew 安装", "en": "Homebrew"},
  "agentCli.channelDesktop": {"zh": "桌面应用内置", "en": "Desktop app"},
  "agentCli.openConversation": {"zh": "打开会话：{title}", "en": "Open conversation: {title}"},
  "agentCli.cancel": {"zh": "停止升级", "en": "Stop upgrade"},
  "agentCli.starting": {"zh": "准备升级…", "en": "Preparing upgrade…"},
  "agentCli.upgrade": {"zh": "升级", "en": "Upgrade"},
  "agentCli.checkUpgrade": {"zh": "检查并升级", "en": "Check and upgrade"},
  "agentCli.checkUpgradeHint": {"zh": "检查新版本，有更新时自动安装", "en": "Checks for new versions and installs automatically"},
  "agentCli.orRunInTerminal": {"zh": "也可在终端运行：", "en": "Or run in a terminal:"},
  "agentCli.upgradeUnavailableInApp": {"zh": "当前无法在 Curia 内升级，可在终端运行：", "en": "Upgrades are unavailable in Curia. Run in a terminal:"},
  "agentCli.backendOutdatedUpgradeHint": {"zh": "当前后台暂不支持在应用内升级，可在终端运行：", "en": "This backend does not support in-app upgrades. Run in a terminal:"},
  "agentCli.check": {"zh": "检查更新", "en": "Check for updates"},
  "agentCli.output": {"zh": "查看升级输出", "en": "View upgrade output"},
  "agentCli.manual": {"zh": "无法确认可自动升级的安装来源，请按原安装方式手动升级。", "en": "The installation source could not be verified for automatic upgrades. Upgrade using the original installation method."},
  "agentCli.running": {"zh": "正在升级…", "en": "Upgrading…"},
  "agentCli.succeeded": {"zh": "升级成功，已验证新版本", "en": "Upgrade complete; new version verified"},
  "agentCli.unchanged": {"zh": "版本未变化", "en": "Version unchanged"},
  "agentCli.cancelled": {"zh": "升级已停止", "en": "Upgrade stopped"},
  "agentCli.failed": {"zh": "升级或检查未完成", "en": "Upgrade or check incomplete"},
  "agentCli.current": {"zh": "已是最新稳定版本或更新版本", "en": "At or above the latest stable version"},
  "agentCli.available": {"zh": "有新版本可用", "en": "Update available"},
  "agentCli.appManaged": {"zh": "随所属桌面应用更新，请更新该应用", "en": "Managed by its desktop app; update that app"},
  "agentCli.selfManaged": {"zh": "由工具检查最新版本并升级", "en": "Updates checked and installed by the tool"},
  "agentCli.missing": {"zh": "未找到 CLI", "en": "CLI not found"},
  "agentCli.unknown": {"zh": "暂时无法确认最新版本", "en": "Latest version could not be confirmed"},
  "agentCli.latestUncompared": {"zh": "已查到最新版本 {version}，尚未完成版本比较", "en": "Latest version {version} found; version comparison is incomplete"},
  "agentCli.updateTo": {"zh": "可更新至 {version}", "en": "Update available: {version}"},
  "agentCli.uncheckedLatest": {"zh": "Curia 验证到 {checked}，还没验证过 {latest}。", "en": "Curia was checked with {checked}, not yet with {latest}."},
  "agentCli.uncheckedCurrent": {"zh": "比已验证版本新。", "en": "Newer than the verified version."},
  "agentCli.rollback": {"zh": "用不了时可以退回：", "en": "If it stops working, go back:"},
  "agentCli.rollbackTo": {"zh": "用不了可退回 {checked}。", "en": "If it fails, go back to {checked}."},
  "agentCli.backendNotice": {"zh": "当前暂时无法在这里升级 Agent，不影响已安装 Agent 的使用。", "en": "Agent upgrades are currently unavailable here. Installed agents can still be used."},
  "agentCli.backendNoticeDetails": {"zh": "正在运行的 Curia 后台尚不支持升级。重启后台会中断 Agent 进程，需要等运行中的工作结束后再处理；只关闭窗口不会重启后台。", "en": "The running Curia backend does not support upgrades yet. Restarting it interrupts agent processes, so ongoing work must finish first. Closing the window does not restart the backend."},
  "InstalledAgentsSettings.backend": {"zh":"运行后端","en":"Runtime backend"},
  "InstalledAgentsSettings.backendAuto": {"zh":"自动","en":"Auto"},
  "InstalledAgentsSettings.details": {"zh": "详情", "en": "Details"},
  "InstalledAgentsSettings.signInUnknown": {"zh": "尚未确认登录状态", "en": "Sign-in status has not been confirmed"},
  "agentCli.active": {"zh": "该 Agent 仍有进程在运行（包括空闲会话、登录或临时调用），退出后再升级。", "en": "This agent still has a running process, including idle chats, sign-in, or temporary calls. Exit it before upgrading."},
  "agentCli.busy": {"zh": "另一个 CLI 升级正在进行，请稍后重试。", "en": "Another CLI upgrade is in progress. Try again later."},
  "agentCli.daemonOutdated": {"zh": "当前后台版本不支持升级；待运行中的工作结束后重启 Curia 后台。", "en": "This backend does not support upgrades. Restart the Curia backend after running work has finished."},
  "agentCli.changed": {"zh": "CLI 路径或安装来源已变化，请重新检查更新。", "en": "The CLI path or installation source changed. Check for updates again."},
  "agentCli.network": {"zh": "未能查询最新版本，请检查网络后重试。", "en": "Could not query the latest version. Check your connection and retry."},
  "agentCli.unchangedHint": {"zh": "命令已完成，但版本未变化；请查看输出确认安装状态。", "en": "The command finished but the version did not change. Review the output to confirm installation status."},
  "agentCli.unverified": {"zh": "升级后无法验证版本，请查看输出并重新检测。", "en": "The version could not be verified after upgrading. Review the output and scan again."},
  "agentCli.timeout": {"zh": "升级超过 5 分钟，已请求停止；请查看输出后重试。", "en": "The upgrade exceeded 5 minutes and was asked to stop. Review the output before retrying."},
  "agentCli.disconnected": {"zh": "后台连接已断开，重连后将恢复升级状态。", "en": "Backend disconnected. Upgrade status will recover after reconnection."},
  "agentCli.interrupted": {"zh": "未找到升级进程，无法确认结果；请重新检查版本。", "en": "The upgrade process could not be found. Check the version again."},
  "agentCli.failedHint": {"zh": "命令未成功完成，请查看终端输出检查网络、权限或文件占用后重试。", "en": "The command did not complete successfully. Review terminal output for connection, permission, or file-lock errors before retrying."},

  "sidebar.tasks": { "zh": "任务", "en": "Tasks" },
  "sidebar.conversations": { "zh": "会话", "en": "Chats" },
  "sidebar.conversationsUnread": { "zh": "会话 · {count} 个会话有未读回复", "en": "Chats · {count} unread {count, plural, one {chat} other {chats}}" },
  "squad.readOnlyUnsupported": { "zh": "团队中的主持人或只读成员需要使用支持只读模式的外部智能体。请在团队设置中修改。", "en": "The team lead and read-only members need agents that support read-only mode. Update the team settings." },
  "squad.leaderReadOnly": { "zh": "请选择有效的主持人", "en": "Select a valid host" },
  "squad.developerRequired": { "zh": "至少需要一名开发成员", "en": "At least one developer is required" },
  "squad.memberDuplicate": { "zh": "成员标识和名称不能重复", "en": "Member IDs and names must be unique" },
  "SettingsPage.theme": { "zh": "主题", "en": "Theme" },
  "App.chooseOrCreateAGroupChat": {
    "zh": "选择或新建一个讨论",
    "en": "Choose or create a discussion"
  },
  "App.chooseOrCreateAConversation": {
    "zh": "选择或新建一条会话",
    "en": "Choose or create a chat"
  },
  "approvalChoiceText.thisRun": {
    "zh": "这次运行内",
    "en": "This run"
  },
  "approvalChoiceText.futureRunsInThisProject": {
    "zh": "本项目以后",
    "en": "Future runs in this project"
  },
  "approvalChoiceText.futureRunsInAllProjects": {
    "zh": "所有项目以后",
    "en": "Future runs in all projects"
  },
  "approvalChoiceText.futureRuns": {
    "zh": "以后",
    "en": "Future runs"
  },
  "approvalChoiceText.expiresWhenTheAgentStopsOrRestarts": {
    "zh": "Agent 停下或重启后就失效",
    "en": "Expires when the Agent stops or restarts"
  },
  "approvalChoiceText.savedToThisProjectSClaudeSettingsLocal": {
    "zh": "写进本项目的 .claude/settings.local.json（Git 忽略），之后的会话也生效",
    "en": "Saved to this project's .claude/settings.local.json (ignored by Git), including future conversations"
  },
  "approvalChoiceText.savedToThisProjectSClaudeSettingsJson": {
    "zh": "写进本项目的 .claude/settings.json，提交后才会随仓库共享",
    "en": "Saved to this project's .claude/settings.json; commit it to share with your repository"
  },
  "approvalChoiceText.savedToClaudeSettingsJsonForAllProjects": {
    "zh": "写进 ~/.claude/settings.json，所有项目都生效",
    "en": "Saved to ~/.claude/settings.json for all projects"
  },
  "approvalChoiceText.savedInTheAgentSRulesIncludingFuture": {
    "zh": "记进 Agent 自己的规则，之后的会话也生效",
    "en": "Saved in the Agent's rules, including future conversations"
  },
  "approvalChoiceText.andItemsInTotal": {
    "zh": "{shown} 等 {value2} 项",
    "en": "{shown} and {value2} {value2, plural, one {item} other {items}} in total"
  },
  "approvalChoiceText.donTAskForCommandsStartingWith": {
    "zh": "以 {value1} 开头的命令不再问",
    "en": "Don't ask for commands starting with {value1}"
  },
  "approvalChoiceText.neverAllow": {
    "zh": "都不许用 {what}",
    "en": "Never allow {what}"
  },
  "approvalChoiceText.alwaysAskBefore": {
    "zh": "{what} 每次都先问",
    "en": "Always ask before {what}"
  },
  "approvalChoiceText.donTAskBefore": {
    "zh": "{what} 不再问",
    "en": "Don't ask before {what}"
  },
  "approvalChoiceText.switchToMode": {
    "zh": "改用「{value1}」模式",
    "en": "Switch to “{value1}” mode"
  },
  "approvalChoiceText.donTAskToAccess": {
    "zh": "访问 {what} 不再问",
    "en": "Don't ask to access {what}"
  },
  "approvalChoiceText.donTAskForThisCommand": {
    "zh": "这条命令不再问",
    "en": "Don't ask for this command"
  },
  "approvalChoiceText.donTAskToEdit": {
    "zh": "改 {what} 不再问",
    "en": "Don't ask to edit {what}"
  },
  "approvalChoiceText.donTAskToEditTheseFiles": {
    "zh": "改这些文件不再问",
    "en": "Don't ask to edit these files"
  },
  "approvalChoiceText.neverAllowAccessTo": {
    "zh": "都不许访问 {what}",
    "en": "Never allow access to {what}"
  },
  "approvalChoiceText.additionalRulesSuggestedByTheAgent": {
    "zh": "还有 Agent 建议的其他规则",
    "en": "Additional rules suggested by the Agent"
  },
  "approvalChoiceText.deny": {
    "zh": "拒绝",
    "en": "Deny"
  },
  "approvalChoiceText.allowOnce": {
    "zh": "允许这一次",
    "en": "Allow once"
  },
  "approvalChoiceText.allow": {
    "zh": "允许",
    "en": "Allow"
  },
  "approvalChoiceText.denyAndRemember": {
    "zh": "拒绝并记住",
    "en": "Deny and remember"
  },
  "approvalChoiceText.allowAndRemember": {
    "zh": "允许并记住",
    "en": "Allow and remember"
  },
  "approvalChoiceText.denied": {
    "zh": "已拒绝",
    "en": "Denied"
  },
  "approvalChoiceText.allowed": {
    "zh": "已允许",
    "en": "Allowed"
  },
  "attachmentImages.exceeds10mbAndWasNotAdded": {
    "zh": "「{value1}」超过 10MB，没有添加",
    "en": "“{value1}” exceeds 10MB and was not added"
  },
  "attention.agentExitedUnexpectedlyCodeSendAMessageTo": {
    "zh": "Agent 异常退出（code {value1}），发消息会重新启动它",
    "en": "Agent exited unexpectedly (code {value1}). Send a message to restart it"
  },
  "attention.agentNeedsYourApprovalOrAnswer": {
    "zh": "Agent 在等你允许或回答",
    "en": "Agent needs your approval or answer"
  },
  "attention.agentFinishedThisTurnAndHasAQuestion": {
    "zh": "Agent 这一轮做完了，有个问题等你回答",
    "en": "Agent finished this turn and has a question for you"
  },
  "attention.teamMemberNeedsYourApprovalOrAnswer": {"zh": "团队成员在等你确认或回答", "en": "A team member needs your approval or an answer"},
  "attention.teamMemberFailed": {"zh": "团队成员工作失败", "en": "A team member’s work failed"},
  "attention.turnFailed": {"zh": "本轮执行失败", "en": "The turn failed"},
  "attention.modelUnavailable": {"zh": "模型服务不可用", "en": "Model service unavailable"},
  "attention.credentialsInvalid": {"zh": "API 凭据需要更新", "en": "API credentials need updating"},
  "attention.teamDeliveredForReview": {"zh": "已提交成果，待验收", "en": "Team results are ready for review"},
  "attention.agentFinishedThisTurn": {
    "zh": "Agent 这一轮做完了",
    "en": "Agent finished this turn"
  },
  "browserActivity.openingPage": {
    "zh": "正在打开页面…",
    "en": "Opening page…"
  },
  "browserActivity.readingPage": {
    "zh": "正在读取页面…",
    "en": "Reading page…"
  },
  "browserActivity.interactingWithPage": {
    "zh": "正在操作页面…",
    "en": "Interacting with page…"
  },
  "browserActivity.typing": {
    "zh": "正在输入内容…",
    "en": "Typing…"
  },
  "browserActivity.scrolling": {
    "zh": "正在滚动页面…",
    "en": "Scrolling…"
  },
  "browserActivity.takingScreenshot": {
    "zh": "正在截取页面…",
    "en": "Taking screenshot…"
  },
  "browserActivity.managingTabs": {
    "zh": "正在管理标签页…",
    "en": "Managing tabs…"
  },
  "browserActivity.waitingForPage": {
    "zh": "正在等待页面…",
    "en": "Waiting for page…"
  },
  "browserActivity.usingBrowser": {
    "zh": "正在操作浏览器…",
    "en": "Using browser…"
  },
  "chatCommands.arguments": {
    "zh": "参数",
    "en": "Arguments"
  },
  "chatNotices.claudeSUsageLimitWasReachedResets": {
    "zh": "Claude 的用量到了上限，{value1}{time} 恢复",
    "en": "Claude's usage limit was reached. Resets {value1}{time}"
  },
  "chatNotices.claudeNotLoggedIn": {
    "zh": "Claude Code 还没有登录。请在运行位置的终端里运行 claude，再输入 /login 登录后重试",
    "en": "Claude Code is not logged in. Run claude in the terminal of the current backend location, then enter /login and try again"
  },
  "chatState.listedToDos": {
    "zh": "列出 {value1} 项待办",
    "en": "Listed {value1} to-dos"
  },
  "chatState.completed": {
    "zh": "完成{value1}",
    "en": "Completed {value1}"
  },
  "chatState.started": {
    "zh": "开始{value1}",
    "en": "Started {value1}"
  },
  "chatState.addedItems": {
    "zh": "新增 {value1} 项",
    "en": "Added {value1} {value1, plural, one {item} other {items}}"
  },
  "chatTools.command": {
    "zh": "命令",
    "en": "Command"
  },
  "chatTools.monitor": {
    "zh": "监视",
    "en": "Monitor"
  },
  "chatTools.read": {
    "zh": "读取",
    "en": "Read"
  },
  "chatTools.viewImage": {
    "zh": "查看图片",
    "en": "View image"
  },
  "chatTools.generateImage": {
    "zh": "生成图片",
    "en": "Generate image"
  },
  "chatTools.write": {
    "zh": "写入",
    "en": "Write"
  },
  "chatTools.edit": {
    "zh": "编辑",
    "en": "Edit"
  },
  "chatTools.editNotebook": {
    "zh": "编辑笔记本",
    "en": "Edit notebook"
  },
  "chatTools.modifyFiles": {
    "zh": "修改文件",
    "en": "Modify files"
  },
  "chatTools.mcpTool": {
    "zh": "MCP 工具",
    "en": "MCP tool"
  },
  "chatTools.search": {
    "zh": "搜索",
    "en": "Search"
  },
  "chatTools.findFiles": {
    "zh": "查找文件",
    "en": "Find files"
  },
  "chatTools.readPage": {
    "zh": "读取网页",
    "en": "Read page"
  },
  "chatTools.searchWeb": {
    "zh": "搜索网页",
    "en": "Search web"
  },
  "chatTools.subAgent": {
    "zh": "子智能体",
    "en": "Sub-agent"
  },
  "chatTools.toDos": {
    "zh": "待办",
    "en": "To-dos"
  },
  "chatTools.plan": {
    "zh": "计划",
    "en": "Plan"
  },
  "chatTools.openWebsite": {
    "zh": "打开网站",
    "en": "Open website"
  },
  "chatTools.deleteFile": {
    "zh": "删除文件",
    "en": "Delete file"
  },
  "chatTools.moveFile": {
    "zh": "移动文件",
    "en": "Move file"
  },
  "chatTools.thinking": {
    "zh": "思考",
    "en": "Thinking"
  },
  "chatTools.openPage": {
    "zh": "打开页面",
    "en": "Open page"
  },
  "chatTools.pageSnapshot": {
    "zh": "页面快照",
    "en": "Page snapshot"
  },
  "chatTools.screenshot": {
    "zh": "截图",
    "en": "Screenshot"
  },
  "chatTools.click": {
    "zh": "点击",
    "en": "Click"
  },
  "chatTools.type": {
    "zh": "输入",
    "en": "Type"
  },
  "chatTools.pressKey": {
    "zh": "按键",
    "en": "Press key"
  },
  "chatTools.hover": {
    "zh": "悬停",
    "en": "Hover"
  },
  "chatTools.scroll": {
    "zh": "滚动",
    "en": "Scroll"
  },
  "chatTools.select": {
    "zh": "选择",
    "en": "Select"
  },
  "chatTools.wait": {
    "zh": "等待",
    "en": "Wait"
  },
  "chatTools.tabs": {
    "zh": "标签页",
    "en": "Tabs"
  },
  "chatTools.console": {
    "zh": "控制台",
    "en": "Console"
  },
  "chatTools.runInTerminal": {
    "zh": "在终端运行",
    "en": "Run in terminal"
  },
  "chatTools.readTerminal": {
    "zh": "读终端",
    "en": "Read terminal"
  },
  "chatTools.stopTerminal": {
    "zh": "停终端",
    "en": "Stop terminal"
  },
  "chatTools.listToDos": {
    "zh": "查看待办",
    "en": "List to-dos"
  },
  "chatTools.addToDo": {
    "zh": "记下待办",
    "en": "Add to-do"
  },
  "chatTools.completeToDo": {
    "zh": "勾掉待办",
    "en": "Complete to-do"
  },
  "chatTools.preview": {
    "zh": "预览",
    "en": "Preview"
  },
  "chatTools.viewAntumiRecords": {
    "zh": "查看 Curia 记录",
    "en": "View Curia records"
  },
  "chatTools.readAntumiRecords": {
    "zh": "读取 Curia 记录",
    "en": "Read Curia records"
  },
  "chatTools.readFiles": {
    "zh": "读取 {count} 个文件",
    "en": "Read {count} {count, plural, one {file} other {files}}"
  },
  "chatTools.searchedTimes": {
    "zh": "搜索 {count} 次",
    "en": "Searched {count} {count, plural, one {time} other {times}}"
  },
  "chatTools.ranCommands": {
    "zh": "运行 {count} 个命令",
    "en": "Ran {count} {count, plural, one {command} other {commands}}"
  },
  "chatTools.readPages": {
    "zh": "读取 {count} 个网页",
    "en": "Read {count} {count, plural, one {page} other {pages}}"
  },
  "chatTools.usedBrowserTimes": {
    "zh": "浏览器操作 {count} 次",
    "en": "Used browser {count} {count, plural, one {time} other {times}}"
  },
  "chatTools.times": {
    "zh": "{value1} {count} 次",
    "en": "{value1} {count} {count, plural, one {time} other {times}}"
  },
  "chatTools.s": {
    "zh": "{value1} 秒",
    "en": "{value1}s"
  },
  "chatTools.s_98": {
    "zh": "{seconds} 秒",
    "en": "{seconds}s"
  },
  "chatTools.mS": {
    "zh": "{minutes} 分 {value2} 秒",
    "en": "{minutes}m {value2}s"
  },
  "chatTools.min": {
    "zh": "{minutes} 分钟",
    "en": "{minutes} min"
  },
  "chatTools.hM": {
    "zh": "{value1} 小时 {value2} 分",
    "en": "{value1}h {value2}m"
  },
  "chatTools.h": {
    "zh": "{value1} 小时",
    "en": "{value1}h"
  },
  "codeRun.terminalIsNotReadyTryAgainShortly": {
    "zh": "终端还没准备好，稍后再试",
    "en": "Terminal is not ready. Try again shortly"
  },
  "ActivityHeatmap.mon": {
    "zh": "一",
    "en": "Mon"
  },
  "ActivityHeatmap.wed": {
    "zh": "三",
    "en": "Wed"
  },
  "ActivityHeatmap.fri": {
    "zh": "五",
    "en": "Fri"
  },
  "ActivityHeatmap.sun": {
    "zh": "日",
    "en": "Sun"
  },
  "AgentModelPicker.model": {
    "zh": "模型",
    "en": "Model"
  },
  "AgentModelPicker.loadingModels": {
    "zh": "正在读取模型…",
    "en": "Loading models…"
  },
  "AgentModelPicker.agentDefaultModel": {
    "zh": "Agent 默认模型",
    "en": "Agent default model"
  },
  "AgentPicker.label": {
    "zh": "智能体",
    "en": "Agent"
  },
  "AgentPicker.chooseAgent": {
    "zh": "选择 Agent",
    "en": "Choose Agent"
  },
  "AgentPicker.recommended": {
    "zh": "推荐",
    "en": "Recommended"
  },
  "AgentPicker.notInstalled": {
    "zh": "未安装",
    "en": "Not installed"
  },
  "AgentPicker.unspecified": {
    "zh": "不指定",
    "en": "Unspecified"
  },
  "AgentPicker.agentCannotChangeNow": {
    "zh": "Agent：{value1}（这时不能换）",
    "en": "Agent: {value1} (cannot change now)"
  },
  "AgentPicker.notSelected": {
    "zh": "未选择",
    "en": "Not selected"
  },
  "AgentQuota.mayBeOutdated": {
    "zh": " · 可能已过时",
    "en": " · May be outdated"
  },
  "AgentQuota.resets": {
    "zh": " · {value1} 重置",
    "en": " · Resets {value1}"
  },
  "AgentQuota.limitReached": {
    "zh": "{value1} 已用完{reset}{stale}",
    "en": "{value1} limit reached{reset}{stale}"
  },
  "AgentQuota.remaining": {
    "zh": "剩 {value1}%",
    "en": "{value1}% remaining"
  },
  "AgentQuota.used": {
    "zh": "已用 {used}%",
    "en": "{used}% used"
  },
  "AgentQuota.stillHasQuotaYouCanSwitchToIt": {
    "zh": "\n{value1} 还有额度{value2}，可以先换成它。",
    "en": "\n{value1} still has quota{value2}. You can switch to it first."
  },
  "AgentQuota.youCanAlsoCancelAndUseTheClock": {
    "zh": "\n也可以取消，点旁边的时钟按钮预约，额度恢复后自动开始。",
    "en": "\nYou can also cancel and use the clock button to schedule a start when quota resets."
  },
  "AgentQuota.hasUsedItsQuotaStartWithAnyway": {
    "zh": "{value1} 已用完{value2}额度{value3}。{suggestion}{later}\n\n仍要用 {value6} 启动吗？",
    "en": "{value1} has used its {value2}quota{value3}.{suggestion}{later}\n\nStart with {value6} anyway?"
  },
  "ArchivedBar.thisIsArchivedAndCanOnlyBeViewed": {
    "zh": "这个{what}已归档，只能查看。",
    "en": "This {what} is archived and can only be viewed."
  },
  "ArchivedBar.unarchive": {
    "zh": "取消归档",
    "en": "Unarchive"
  },
  "BranchStatus.noGitBranch": {
    "zh": "无 Git 分支",
    "en": "No Git branch"
  },
  "BranchStatus.detachedHead": {
    "zh": "{value1}（分离 HEAD）",
    "en": "{value1} (detached HEAD)"
  },
  "BranchStatus.copied": {
    "zh": "已复制",
    "en": "Copied"
  },
  "BranchStatus.copyBranchName": {
    "zh": "复制分支名",
    "en": "Copy branch name"
  },
  "BranchStatus.noGit": {
    "zh": "无 Git",
    "en": "No Git"
  },
  "BranchStatus.detachedHead_145": {
    "zh": "{branch}（分离 HEAD）",
    "en": "{branch} (detached HEAD)"
  },
  "BranchStatus.detached": {
    "zh": "分离",
    "en": "Detached"
  },
  "BranchStatus.primaryProject": {
    "zh": "主项目",
    "en": "Primary project"
  },
  "BranchStatus.additionalProject": {
    "zh": "附加项目{value1}",
    "en": "Additional project{value1}"
  },
  "BranchStatus.clean": {
    "zh": "干净",
    "en": "Clean"
  },
  "BranchStatus.changes": {
    "zh": "{value1} 个改动",
    "en": "{value1} {value1, plural, one {change} other {changes}}"
  },
  "BranchStatus.noUpstreamBranch": {
    "zh": "没有跟踪远程分支",
    "en": "No upstream branch"
  },
  "BranchStatus.commitsAhead": {
    "zh": "领先 {ahead} 个提交",
    "en": "{ahead} {ahead, plural, one {commit} other {commits}} ahead"
  },
  "BranchStatus.commitsBehind": {
    "zh": "落后 {behind} 个提交",
    "en": "{behind} {behind, plural, one {commit} other {commits}} behind"
  },
  "BranchStatus.upToDate": {
    "zh": "已同步",
    "en": "Up to date"
  },
  "BranchStatus.aheadBehindIsBasedOnTheLastFetched": {
    "zh": "领先 / 落后按上次 fetch 到的远程计算",
    "en": "Ahead / behind is based on the last fetched remote state"
  },
  "BranchStatus.primaryProjectViewGitStatus": {
    "zh": "主项目 {value1}：{value2}{value3}，查看 git 状态",
    "en": "Primary project {value1}: {value2}{value3}, view Git status"
  },
  "BranchStatus.withUncommittedChanges": {
    "zh": "，有未提交的改动",
    "en": ", with uncommitted changes"
  },
  "BranchStatus.gitStatus": {
    "zh": "git 状态",
    "en": "Git status"
  },
  "BrowserActions.page": {"zh": "网页", "en": "Page"},
  "BrowserActions.tab": {"zh": "标签页", "en": "Tab"},
  "BrowserActions.selectedText": {"zh": "选中文字", "en": "Selected text"},
  "BrowserActions.element": {"zh": "页面元素", "en": "Page element"},
  "BrowserActions.sendToChat": {"zh": "添加到输入框", "en": "Add to composer"},
  "BrowserActions.added": {"zh": "已添加到输入框", "en": "Added to composer"},
  "BrowserActions.groupDraftUnsupported": {"zh": "群聊草稿暂不能接收浏览器内容；请切回单聊草稿，或把内容粘贴到群聊主题。", "en": "Group-chat drafts cannot take browser captures yet; switch to a single-chat draft or paste the content into the topic."},
  "BrowserActions.groupDraftImagesUnsupported": {"zh": "群聊草稿暂不能接收浏览器截图；请抓取页面或选区文字，或把图片作为附件加入群聊。", "en": "Group-chat drafts cannot take browser screenshots yet; capture page or selection text, or attach the image to the group draft."},
  "BrowserActions.capturing": {"zh": "正在提取页面内容", "en": "Capturing page context"},
  "BrowserActions.addContextHint": {"zh": "添加到当前会话的输入框，由你确认后发送。", "en": "Add to the current composer for you to review and send."},
  "BrowserActions.noSelection": {"zh": "请先在网页中选中文字，再使用此操作。", "en": "Select text on the webpage first."},
  "BrowserActions.capturePage": {"zh": "页面截图", "en": "Page screenshot"},
  "BrowserActions.captureRegion": {"zh": "框选截图", "en": "Capture an area"},
  "BrowserActions.captureSelection": {"zh": "引用选中文字", "en": "Quote selected text"},
  "BrowserActions.captureElement": {"zh": "选择页面元素", "en": "Select a page element"},
  "BrowserActions.pickElementHint": {"zh": "点击要引用的元素，Esc 取消。", "en": "Click an element to quote it. Esc to cancel."},
  "BrowserActions.pickRegionHint": {"zh": "拖动框选截图区域，Esc 取消。", "en": "Drag to capture an area. Esc to cancel."},
  "BrowserActions.share": {"zh": "共享给 Agent", "en": "Share with Agent"},
  "BrowserActions.shared": {"zh": "管理页面共享", "en": "Manage page sharing"},
  "BrowserActions.sharedWith": {"zh": "已共享给「{name}」", "en": "Shared with “{name}”"},
  "BrowserActions.shareHint": {"zh": "共享后，所选会话的 Agent 可读取和操作此页面。停止共享会立即收回权限。", "en": "The selected conversation’s Agent can read and interact with this page. Stop sharing to revoke access."},
  "BrowserActions.chooseConversation": {"zh": "选择会话", "en": "Choose a conversation"},
  "BrowserActions.moreConversations": {"zh": "显示更多（还有 {count} 个）", "en": "Show more ({count} left)"},
  "BrowserActions.stopSharing": {"zh": "停止共享", "en": "Stop sharing"},
  "BrowserActions.shareConfirm": {"zh": "共享页面", "en": "Share page"},
  "BrowserActions.developerTools": {"zh": "开发者工具", "en": "Developer tools"},
  "BrowserActions.diagnostics": {"zh": "控制台与网络", "en": "Console and network"},
  "BrowserActions.openDevtools": {"zh": "原生开发者工具", "en": "Native DevTools"},
  "BrowserActions.closeDevtools": {"zh": "关闭开发者工具并恢复 Agent", "en": "Close DevTools and resume Agent"},
  "BrowserActions.console": {"zh": "控制台", "en": "Console"},
  "BrowserActions.network": {"zh": "网络请求", "en": "Network"},
  "BrowserActions.status": {"zh": "状态", "en": "Status"},
  "BrowserActions.method": {"zh": "方法", "en": "Method"},
  "BrowserActions.duration": {"zh": "耗时", "en": "Duration"},
  "BrowserActions.requestDetails": {"zh": "请求详情", "en": "Request details"},
  "BrowserActions.chooseRequest": {"zh": "选择一条请求，查看请求参数与响应内容。", "en": "Select a request to view its parameters and response."},
  "BrowserActions.loadingDetails": {"zh": "正在读取请求详情…", "en": "Loading request details…"},
  "BrowserActions.requestHeaders": {"zh": "请求头", "en": "Request headers"},
  "BrowserActions.requestBody": {"zh": "请求内容", "en": "Request body"},
  "BrowserActions.responseHeaders": {"zh": "响应头", "en": "Response headers"},
  "BrowserActions.responseBody": {"zh": "响应内容", "en": "Response body"},
  "BrowserActions.noNetwork": {"zh": "暂无请求记录，操作或刷新网页后查看。", "en": "No requests yet. Interact with or reload the page."},
  "BrowserActions.noConsole": {"zh": "暂无控制台输出或页面错误。", "en": "No console output or page errors."},
  "BrowserActions.diagnosticsHint": {"zh": "保留最近 100 条请求。打开时加载详情，常见密钥字段已隐藏。", "en": "Keeps the latest 100 requests. Details load on demand; common secret fields are redacted."},
  "BrowserActions.bodyUnavailable": {"zh": "响应内容已不可读取。", "en": "Response body is no longer available."},
  "BrowserActions.bodyBinary": {"zh": "二进制响应，不展示正文。", "en": "Binary response; body not displayed."},
  "BrowserActions.bodyLarge": {"zh": "响应超过 128 KiB，不展示正文。", "en": "Response exceeds 128 KiB; body not displayed."},
  "BrowserActions.bodyPending": {"zh": "响应内容尚未就绪。", "en": "Response body is not ready."},
  "BrowserActions.bodyTruncated": {"zh": "响应内容已截取前 16 KiB。", "en": "Body truncated to 16 KiB."},
  "BrowserBookmarks.bookmarks": {"zh":"收藏","en":"Bookmarks"},
  "BrowserBookmarks.bookmarkThisPage": {"zh":"收藏这个页面","en":"Bookmark this page"},
  "BrowserBookmarks.removeBookmark": {"zh":"取消收藏","en":"Remove bookmark"},
  "BrowserBookmarks.deleteBookmark": {"zh":"删除收藏 {title}","en":"Delete bookmark {title}"},
  "BrowserBookmarks.searchBookmarks": {"zh":"搜索收藏","en":"Search bookmarks"},
  "BrowserHistory.frequentPages": {"zh":"常去页面","en":"Most visited"},
  "BrowserHistory.searchPages": {"zh":"搜索常去页面","en":"Search most visited"},
  "BrowserHistory.visits": {"zh":"{count} 次","en":"{count} visits"},
  "BrowserHistory.noMatchingPages": {"zh":"没有匹配的页面","en":"No matching pages"},
  "BrowserHistory.noPagesYet": {"zh":"还没有访问过的页面","en":"No pages visited yet"},
  "BrowserHistory.includeAgents": {"zh":"含 Agent 打开的","en":"Include agents' pages"},
  "BrowserHistory.deleteEntry": {"zh":"从历史中删除 {title}","en":"Remove {title} from history"},
  "BrowserHistory.clearHistory": {"zh":"清除浏览历史","en":"Clear history"},
  "BrowserHistory.confirmClear": {"zh":"确认清除","en":"Clear all"},
  "BrowserHistory.cancel": {"zh":"取消","en":"Cancel"},
  "BrowserHistory.suggestions": {"zh":"浏览历史中的页面","en":"Pages from history"},
  "BrowserBookmarks.noBookmarksYet": {"zh":"暂无收藏。点地址栏星标添加，或从其他浏览器导入。","en":"No bookmarks yet. Click the star in the address bar to keep a page, or import from another browser."},
  "BrowserBookmarks.noMatchingBookmarks": {"zh":"没有匹配的收藏","en":"No matching bookmarks"},
  "BrowserBookmarks.moreBookmarks": {"zh":"还有 {count} 个，搜索可以缩小范围","en":"{count} more. Search to narrow them down."},
  "BrowserBookmarks.importFromOtherBrowsers": {"zh":"从其他浏览器导入…","en":"Import from other browsers…"},
  "BrowserBookmarks.importBookmarks": {"zh":"导入收藏","en":"Import bookmarks"},
  "BrowserBookmarks.lookingForBrowsers": {"zh":"正在查找本机的浏览器…","en":"Looking for browsers on this computer…"},
  "BrowserBookmarks.noBrowserBookmarksFound": {"zh":"未找到可导入的浏览器收藏（Chrome、Edge、Brave、Ego Lite、Opera、Vivaldi、Yandex、360 等）。","en":"No bookmarks found from Chrome, Edge, Brave, Ego Lite, Opera, Vivaldi, Yandex, 360 or similar browsers on this computer."},
  "BrowserBookmarks.profileCount": {"zh":"{profile} · {count} 个","en":"{profile} · {count}"},
  "BrowserBookmarks.fromHtmlFile": {"zh":"从 HTML 文件导入…","en":"Import from HTML file…"},
  "BrowserBookmarks.safariFirefoxExport": {"zh":"Safari、Firefox 等导出的收藏文件","en":"Bookmarks exported from Safari, Firefox and others"},
  "BrowserBookmarks.importedCount": {"zh":"已导入 {added} 个，跳过 {skipped} 个（已收藏或超出上限）","en":"Imported {added}, skipped {skipped} (already kept or over the limit)"},
  "BrowserBookmarks.couldNotReadBookmarks": {"zh":"没能读取这些收藏","en":"Could not read these bookmarks"},
  "BrowserBookmarks.backToBookmarks": {"zh":"返回收藏","en":"Back to bookmarks"},
  "chatTools.findBookmarks": {"zh":"查找收藏","en":"Find bookmarks"},
  "BrowserPanel.newTab": {
    "zh": "新标签页",
    "en": "New tab"
  },
  "BrowserPanel.closeTab": {
    "zh": "关闭标签页 {value1}",
    "en": "Close tab {value1}"
  },
  "BrowserPanel.tabActions": {
    "zh": "标签页操作",
    "en": "Tab actions"
  },
  "BrowserPanel.reloadTab": {
    "zh": "重新加载",
    "en": "Reload"
  },
  "BrowserPanel.duplicateTab": {
    "zh": "复制标签页",
    "en": "Duplicate tab"
  },
  "BrowserPanel.copyTabUrl": {
    "zh": "复制链接地址",
    "en": "Copy link address"
  },
  "BrowserPanel.closeTabsRight": {
    "zh": "关闭右侧标签页",
    "en": "Close tabs to the right"
  },
  "BrowserPanel.closeOtherTabs": {
    "zh": "关闭其他标签页",
    "en": "Close other tabs"
  },
  "BrowserPanel.closeThisTab": {
    "zh": "关闭标签页",
    "en": "Close tab"
  },
  "BrowserPanel.phone390844": {
    "zh": "手机 390×844",
    "en": "Phone 390×844"
  },
  "BrowserPanel.tablet7681024": {
    "zh": "平板 768×1024",
    "en": "Tablet 768×1024"
  },
  "BrowserPanel.desktop1280800": {
    "zh": "桌面 1280×800",
    "en": "Desktop 1280×800"
  },
  "BrowserPanel.wide19201080": {
    "zh": "宽屏 1920×1080",
    "en": "Wide 1920×1080"
  },
  "BrowserPanel.matchPanel": {
    "zh": "跟随面板",
    "en": "Match panel"
  },
  "BrowserPanel.pageMatchesPanelSize": {
    "zh": "页面和面板一样大",
    "en": "Page matches panel size"
  },
  "BrowserPanel.setByAgent": {
    "zh": "Agent 定的",
    "en": "Set by Agent"
  },
  "BrowserPanel.pageSize": {
    "zh": "页面尺寸",
    "en": "Page size"
  },
  "BrowserPanel.pagesAreDisplayedInTheAntumiApp": {
    "zh": "页面在 Curia 应用里显示",
    "en": "Pages are displayed in the Curia app"
  },
  "BrowserPanel.tabOfConversation": {
    "zh": "{value1} · 会话：{value2}",
    "en": "{value1} · Conversation: {value2}"
  },
  "BrowserPanel.tabOwnerTooltip": {
    "zh": "会话：{value1}\n{value2}",
    "en": "Conversation: {value1}\n{value2}"
  },
  "BrowserPanel.conversation": {
    "zh": "会话",
    "en": "Conversation"
  },
  "BrowserPanel.theBrowserRunsInTheAntumiAppCore": {
    "zh": "后台尚未连接 Curia 内置浏览器。",
    "en": "The browser runs in the Curia app. Core has not connected to it yet."
  },
  "BrowserPanel.isConnectingToTheBrowser": {
    "zh": "{value1} 正在连接浏览器…",
    "en": "{value1} is connecting to the browser…"
  },
  "BrowserPanel.connecting": {
    "zh": "正在连接",
    "en": "Connecting"
  },
  "BrowserPanel.browserError": {
    "zh": "浏览器出了问题：{value1}",
    "en": "Browser error: {value1}"
  },
  "BrowserPanel.unknownError": {
    "zh": "未知错误",
    "en": "Unknown error"
  },
  "BrowserPanel.back": {
    "zh": "后退",
    "en": "Back"
  },
  "BrowserPanel.forward": {
    "zh": "前进",
    "en": "Forward"
  },
  "BrowserPanel.reload": {
    "zh": "刷新",
    "en": "Reload"
  },
  "BrowserPanel.address": {
    "zh": "地址",
    "en": "Address"
  },
  "BrowserPanel.attachScreenshotToChat": {
    "zh": "截图到对话",
    "en": "Attach screenshot to chat"
  },
  "BrowserPanel.saveScreenshotAsImage": {
    "zh": "截图，存为图片",
    "en": "Save screenshot as image"
  },
  "BrowserPanel.noTabsOpenYet": {
    "zh": "还没有打开标签页。",
    "en": "No tabs open yet."
  },
  "BrowserSearch.placeholder": {
    "zh": "搜索或输入网址",
    "en": "Search or type a URL"
  },
  "BrowserSearch.submit": {
    "zh": "搜索",
    "en": "Search"
  },
  "BrowserSearch.engine": {
    "zh": "搜索引擎",
    "en": "Search engine"
  },
  "BrowserSearch.searchWith": {
    "zh": "用 {engine} 搜索“{query}”",
    "en": "Search {engine} for “{query}”"
  },
  "BrowserStart.bookmarks": {
    "zh": "收藏",
    "en": "Bookmarks"
  },
  "BrowserStart.noBookmarks": {
    "zh": "还没有收藏。浏览网页时点地址栏里的 ☆ 即可收藏。",
    "en": "No bookmarks yet. Click the star in the address bar while browsing to keep a page."
  },
  "BrowserStart.moreBookmarks": {
    "zh": "还有 {count} 个收藏，可在地址栏的收藏菜单里查看",
    "en": "{count} more in the bookmarks menu of the address bar"
  },
  "BrowserSidePanel.browser": {
    "zh": "浏览器",
    "en": "Browser"
  },
  "BrowserSidePanel.restore": {
    "zh": "还原",
    "en": "Restore"
  },
  "BrowserSidePanel.maximize": {
    "zh": "最大化",
    "en": "Maximize"
  },
  "BrowserSidePanel.hideBrowser": {
    "zh": "隐藏浏览器",
    "en": "Hide browser"
  },
  "BrowserSidePanel.hideBrowserKeepsRunning": {
    "zh": "隐藏（浏览器继续运行）",
    "en": "Hide (browser keeps running)"
  },
  "PanelWindow.openSeparate": { "zh": "独立窗口", "en": "Own window" },
  "PanelWindow.openSeparateHint": {
    "zh": "打开成独立窗口，可拖到另一块屏幕或全屏",
    "en": "Open in a separate window you can move to another screen or make full screen"
  },
  "PanelWindow.returnToMain": { "zh": "放回主窗口", "en": "Put back" },
  "PanelWindow.returnToMainHint": { "zh": "放回主窗口右侧", "en": "Put back on the right of the main window" },
  "PanelWindow.openFailed": { "zh": "未能打开独立窗口，请重试。", "en": "Could not open the separate window. Try again." },
  "PanelWindow.sendFailed": { "zh": "未能加入聊天草稿，请重试。", "en": "Could not add to the chat draft. Try again." },
  "ChatBrowserWindow.browserActionCompleted": {
    "zh": "浏览器操作已完成",
    "en": "Browser action completed"
  },
  "ChatBrowserWindow.browserActionFailed": {
    "zh": "浏览器操作失败",
    "en": "Browser action failed"
  },
  "ChatBrowserWindow.browserActionDenied": {
    "zh": "浏览器操作已拒绝",
    "en": "Browser action denied"
  },
  "ChatBrowserWindow.browserActionInterrupted": {
    "zh": "浏览器操作已中断",
    "en": "Browser action interrupted"
  },
  "ChatBrowserWindow.closed": { "zh": "已关闭", "en": "Closed" },
  "ChatBrowserWindow.closedTab": { "zh": "{title}（已关闭）", "en": "{title} (closed)" },
  "ChatBrowserWindow.openTab": {
    "zh": "在浏览器面板打开 {title}",
    "en": "Open {title} in the browser panel"
  },
  "ChatBrowserWindow.openInPanel": {
    "zh": "在浏览器面板打开",
    "en": "Open in the browser panel"
  },
  "backgroundWork.badge": {
    "zh": "后台",
    "en": "Background"
  },
  "backgroundWork.limitAt": {
    "zh": "{time} 到上限",
    "en": "Limit at {time}"
  },
  "backgroundWork.limitIn": {
    "zh": "{time}后到上限",
    "en": "Limit in {time}"
  },
  "backgroundWork.stoppedAtLimit": {
    "zh": "跑满 {time}上限，被停止",
    "en": "Stopped at its {time} limit"
  },
  "backgroundWork.stoppedAtTheLimit": {
    "zh": "到后台时长上限，被停止",
    "en": "Stopped at its background time limit"
  },
  "backgroundWork.ranFor": {
    "zh": "已运行 {time}",
    "en": "Running for {time}"
  },
  "backgroundWork.listTitle": {
    "zh": "后台运行中",
    "en": "Running in background"
  },
  "backgroundWork.stop": {
    "zh": "停止",
    "en": "Stop"
  },
  "backgroundWork.stopping": {
    "zh": "正在停止…",
    "en": "Stopping…"
  },
  "backgroundWork.stopNamed": {
    "zh": "停止 {name}",
    "en": "Stop {name}"
  },
  "backgroundWork.stoppedByYou": {
    "zh": "已手动停止",
    "en": "Stopped by you"
  },
  "ChatBrowserCard.viewFullPageScreenshot": {
    "zh": "查看完整的长截图",
    "en": "View full-page screenshot"
  },
  "ChatBrowserCard.viewScreenshot": {
    "zh": "查看截图",
    "en": "View screenshot"
  },
  "ChatBrowserCard.fullPageScreenshotClickToView": {
    "zh": "查看全图",
    "en": "View full image"
  },
  "ChatBrowserCard.imageIsNoLongerAvailable": {
    "zh": "图片不在了：{path}",
    "en": "Image is no longer available: {path}"
  },
  "ChatBrowserCard.viewImage": {
    "zh": "查看图片 {path}",
    "en": "View image {path}"
  },
  "ChatBrowserCard.open": {
    "zh": "打开",
    "en": "Open"
  },
  "ChatBrowserCard.browserActions": {
    "zh": "浏览器操作 {value1} 次",
    "en": "Browser actions: {value1}"
  },
  "ChatCodeRun.runInThisConversationSTerminal": {
    "zh": "在这条会话的终端里运行",
    "en": "Run in this conversation's terminal"
  },
  "ChatCodeRun.pasteIntoThisConversationSTerminalThenPress": {
    "zh": "粘贴到这条会话的终端，确认后按回车运行",
    "en": "Paste into this conversation's terminal, then press Enter to run"
  },
  "ChatCodeRun.run": {
    "zh": "运行",
    "en": "Run"
  },
  "ChatCodeRun.pasteIntoTerminal": {
    "zh": "粘贴到终端",
    "en": "Paste into terminal"
  },
  "ChatCodeRun.moreRunOptions": {
    "zh": "更多运行方式",
    "en": "More run options"
  },
  "ChatCodeRun.runOptions": {
    "zh": "运行方式",
    "en": "Run options"
  },
  "ChatCodeRun.pasteOnlyPressEnterAfterReviewing": {
    "zh": "不执行，看过再按回车",
    "en": "Paste only; press Enter after reviewing"
  },
  "ChatCommandMenu.loading": {
    "zh": "正在加载命令和技能…",
    "en": "Loading commands and skills…"
  },
  "ChatCommandMenu.myCommands": {
    "zh": "我的命令",
    "en": "My commands"
  },
  "ChatCommandMenu.slashCommands": {
    "zh": "斜杠命令",
    "en": "Slash commands"
  },
  "ChatCommandMenu.commands": {
    "zh": "{agentLabel} 命令",
    "en": "{agentLabel} {agentLabel, plural, one {command} other {commands}}"
  },
  "ChatCommandMenu.skills": {
    "zh": "技能",
    "en": "Skills"
  },
  "ChatCommandMenu.navigateSelectCompleteClose": {
    "zh": "{value1} 选择 {value2} 选用 {value3} 补全 {value4} 关闭",
    "en": "{value1} Navigate {value2} Select {value3} Complete {value4} Close"
  },
  "ChatComposer.quotes": {
    "zh": "（引用 {value1} 段）",
    "en": "({value1} {value1, plural, one {quote} other {quotes}})"
  },
  "ChatComposer.imagesOnly": {
    "zh": "（只有图片）",
    "en": "(Images only)"
  },
  "ChatComposer.images": {
    "zh": "{value1} 张图片",
    "en": "{value1} {value1, plural, one {image} other {images}}"
  },
  "ChatComposer.sendThisMessage": {
    "zh": "发送这条",
    "en": "Send this message"
  },
  "ChatComposer.insertIntoTheCurrentTurnImmediately": {
    "zh": "立刻插入到进行中的回合",
    "en": "Insert into the current turn immediately"
  },
  "ChatComposer.moveUp": { "zh": "上移", "en": "Move up" },
  "ChatComposer.moveDown": { "zh": "下移", "en": "Move down" },
  "ChatComposer.insertNow": {
    "zh": "立刻插入",
    "en": "Insert now"
  },
  "ChatComposer.editInComposer": {
    "zh": "编辑，放回输入框",
    "en": "Edit in composer"
  },
  "ChatComposer.previousTurnUnfinishedNotSent": {
    "zh": "上一回合没有完成，还没发：",
    "en": "Previous turn unfinished; not sent:"
  },
  "ChatComposer.sendAfterThisTurn": {
    "zh": "回合结束后发送：",
    "en": "Send after this turn:"
  },
  "ChatComposer.unsentMessages": {
    "zh": "{value1} 条没发出",
    "en": "{value1} unsent messages"
  },
  "ChatComposer.queuedMessages": {
    "zh": "{value1} 条排队",
    "en": "{value1} queued messages"
  },
  "ChatComposer.next": {
    "zh": "下一条：{value1}",
    "en": "Next: {value1}"
  },
  "ChatComposer.resumeSendingTheFirstMessage": {
    "zh": "继续发送第 1 条",
    "en": "Resume sending the first message"
  },
  "ChatComposer.retryTheFirstMessageAboveFirst": {
    "zh": "请先重试上面的首条消息",
    "en": "Retry the first message above first"
  },
  "ChatComposer.sendingFirstMessage": {
    "zh": "正在发送首条消息…",
    "en": "Sending first message…"
  },
  "ChatComposer.starting": {
    "zh": "正在启动 {value1}…",
    "en": "Starting {value1}…"
  },
  "ChatComposer.preparingWait": {
    "zh": "正在准备会话，准备好再发消息",
    "en": "Preparing the conversation; send once it is ready"
  },
  "ChatComposer.preparingRetry": {
    "zh": "会话准备失败，先重试",
    "en": "Conversation preparation failed; retry first"
  },
  "ChatComposer.switchingPermission": {
    "zh": "正在切换权限并重启会话，仍可编辑消息…",
    "en": "Switching permission mode and restarting; you can keep editing…"
  },
  "ChatComposer.messagePlaceholder": {"zh": "发消息…", "en": "Message…"},
  "ConversationDraft.messagePlaceholder": {"zh": "给 {name} 发消息…", "en": "Message {name}…"},
  "ChatContextMenu.createTask": {"zh": "从内容新建任务", "en": "Create task from content"},
  "ChatComposer.messageToAgent": {
    "zh": "给 Agent 的消息",
    "en": "Message to Agent"
  },
  "ChatComposer.askHelper": {
    "zh": "交给小助手…",
    "en": "Ask helper…"
  },
  "ChatComposer.handOffToAddInstructionsOrPressEnter": {"zh": "补充要求（可选）", "en": "Additional instructions (optional)"},
  "ChatComposer.memberEditing": {"zh": "成员正在修改文件，已提醒主智能体避让；可继续讨论。", "en": "A member is editing files. Keep talking; the main Agent is told to leave the files alone for now"},
  "ChatComposer.handOffTo": {
    "zh": "移交给 {value1}",
    "en": "Hand off to {value1}"
  },
  "ChatComposer.cannotHandOffYet": {
    "zh": "还不能移交：{value1}",
    "en": "Cannot hand off yet: {value1}"
  },
  "ChatComposer.handOffToEnter": {"zh": "{value1}交给 {value2} 接着做{keys}", "en": "{value1}Hand off to {value2}{keys}"},
  "ChatComposer.stop": {
    "zh": "停止 {value1}，",
    "en": "Stop {value1}, "
  },
  "ChatComposer.waysToSend": {
    "zh": "发送方式",
    "en": "Ways to send"
  },
  "ChatComposer.send": {
    "zh": "发送",
    "en": "Send"
  },
  "ChatComposer.interrupt": {
    "zh": "中断",
    "en": "Interrupt"
  },
  "ChatComposer.cancelStartup": {
    "zh": "取消启动",
    "en": "Cancel startup"
  },
  "ChatComposer.sendAfterTheTurn": {
    "zh": "回合结束后发送",
    "en": "Send after this turn"
  },
  "ChatComposer.sendToNewConversation": {
    "zh": "发到新会话",
    "en": "Send to new conversation"
  },
  "ChatContextMenu.fileNotFound": {
    "zh": "找不到文件",
    "en": "File not found"
  },
  "ChatContextMenu.cannotAccessFile": {
    "zh": "无法访问文件",
    "en": "Cannot access file"
  },
  "ChatContextMenu.translationOfSelection": {
    "zh": "选中内容的翻译",
    "en": "Translation of selection"
  },
  "ChatContextMenu.chatContent": {
    "zh": "聊天内容",
    "en": "Chat content"
  },
  "ChatContextMenu.translate": {
    "zh": "翻译",
    "en": "Translate"
  },
  "ChatContextMenu.copySelection": {
    "zh": "复制选中内容",
    "en": "Copy selection"
  },
  "ChatContextMenu.copyContent": {
    "zh": "复制所在内容",
    "en": "Copy content"
  },
  "ChatContextMenu.copyCode": {
    "zh": "复制代码",
    "en": "Copy code"
  },
  "ChatContextMenu.copyLink": {
    "zh": "复制链接",
    "en": "Copy link"
  },
  "ChatContextMenu.showInFileManager": {
    "zh": "在文件管理器中显示",
    "en": "Show in file manager"
  },
  "ChatContextMenu.findingFile": {
    "zh": "正在查找文件…",
    "en": "Finding file…"
  },
  "ChatContextMenu.nothingToCopy": {
    "zh": "没有可复制的内容",
    "en": "Nothing to copy"
  },
  "ChatContextMenu.translateTo": {
    "zh": "译成{value1}{value2}",
    "en": "Translate to {value1}{value2}"
  },
  "ChatContextMenu.translatedBy": {
    "zh": " · 由 {value1} 翻译",
    "en": " · Translated by {value1}"
  },
  "ChatContextMenu.translating": {
    "zh": "{value1}翻译中…",
    "en": "{value1}Translating…"
  },
  "ChatContextMenu.copyTranslation": {
    "zh": "复制译文",
    "en": "Copy translation"
  },
  "ChatContextMenu.retry": {
    "zh": "重试",
    "en": "Retry"
  },
  "ChatContextMenu.askHelper": {
    "zh": "交给小助手",
    "en": "Ask helper"
  },
  "ChatDiagram.viewImage": {
    "zh": "看图",
    "en": "View image"
  },
  "ChatDiagram.viewSource": {
    "zh": "看源码",
    "en": "View source"
  },
  "ChatDiagram.mermaidDiagram": {
    "zh": "Mermaid 图表",
    "en": "Mermaid diagram"
  },
  "ChatDiagram.couldNotRenderDiagramSource": {
    "zh": "图表没能画出来，下面是源码：{value1}",
    "en": "Could not render diagram. Source: {value1}"
  },
  "ChatDock.filesChanged": {
    "zh": "{value1} 个文件改动",
    "en": "{value1} {value1, plural, one {file} other {files}} changed"
  },
  "ChatDock.question": {
    "zh": "提问{value1}",
    "en": "Question{value1}"
  },
  "ChatDock.requestsAwaitingYourResponse": {
    "zh": "等你处理的请求",
    "en": "Requests awaiting your response"
  },
  "ChatDock.scheduled": {
    "zh": "预约 · {value1}：",
    "en": "Scheduled · {value1}:"
  },
  "ChatDock.handlePlanNow": {
    "zh": "现在处理",
    "en": "Handle now"
  },
  "ChatDock.handlePlanNowHint": {
    "zh": "取消预约，现在确认计划",
    "en": "Cancel the schedule and answer the plan now"
  },
  "ChatDock.cancelSchedule": {
    "zh": "取消预约",
    "en": "Cancel schedule"
  },
  "ChatDock.draft": {
    "zh": "草稿：{draft}",
    "en": "Draft: {draft}"
  },
  "ChatDock.replyInThisPane": {
    "zh": "回复这一列…",
    "en": "Reply in this pane…"
  },
  "ChatDock.previousMessage": {
    "zh": "上一条消息",
    "en": "Previous message"
  },
  "ChatFind.searchThisChat": {
    "zh": "当前聊天搜索",
    "en": "Search this chat"
  },
  "ChatFind.searchCurrentChat": {
    "zh": "搜索当前聊天",
    "en": "Search current chat"
  },
  "ChatFind.searchTemporarilyExpandsFoldedContentAndLoadsEarlier": {
    "zh": "搜索时临时展开折叠内容，并加载更早的聊天记录",
    "en": "Search temporarily expands folded content and loads earlier messages"
  },
  "ChatFind.loading": {
    "zh": "加载中…",
    "en": "Loading…"
  },
  "ChatFind.previousResult": {
    "zh": "上一个结果",
    "en": "Previous result"
  },
  "ChatFind.previousResultShiftEnter": {
    "zh": "上一个结果（Shift+Enter）",
    "en": "Previous result (Shift+Enter)"
  },
  "ChatFind.nextResult": {
    "zh": "下一个结果",
    "en": "Next result"
  },
  "ChatFind.nextResultEnter": {
    "zh": "下一个结果（Enter）",
    "en": "Next result (Enter)"
  },
  "ChatFind.closeSearch": {
    "zh": "关闭搜索",
    "en": "Close search"
  },
  "ChatFind.closeSearchEsc": {
    "zh": "关闭搜索（Esc）",
    "en": "Close search (Esc)"
  },
  "ChatFind.failedToLoadEarlierMessages": {
    "zh": "更早的聊天记录读取失败。{value1}",
    "en": "Failed to load earlier messages. {value1}"
  },
  "ChatHandoff.stopTheCurrentAndHandOffTo": {
    "zh": "停止当前的 {value1}，然后交给 {value2} 接着做？",
    "en": "Stop the current {value1} and hand off to {value2}?"
  },
  "ChatHandoff.permissionMode": {
    "zh": "权限模式",
    "en": "Permission mode"
  },
  "ChatHandoff.thisCoreCannotHandOffImagesYet": {
    "zh": "当前 core 还不支持带图片移交，请先升级 core",
    "en": "This core cannot hand off images yet. Update core first."
  },
  "ChatImages.upToImagesPerMessage": {
    "zh": "一条消息最多带 {MAX_CHAT_IMAGES} 张图片",
    "en": "Up to {MAX_CHAT_IMAGES} {MAX_CHAT_IMAGES, plural, one {image} other {images}} per message"
  },
  "ChatImages.addContent": {
    "zh": "添加内容",
    "en": "Add content"
  },
  "ChatImages.addImages": {
    "zh": "添加图片",
    "en": "Add images"
  },
  "DiscussionAttachments.cannotAttachFile": { "zh": "无法添加文件，请重新选择。", "en": "Could not attach the file. Select it again." },
  "DiscussionAttachments.tooManyFiles": { "zh": "一条最多添加 {count} 个文件。", "en": "Up to {count} files per message." },
  "DiscussionAttachments.cannotAttachFolder": { "zh": "请添加文件，不能添加文件夹。", "en": "Select files, not folders." },
  "DiscussionAttachments.removeFile": { "zh": "删除文件", "en": "Remove file" },
  "DiscussionAttachments.uploadingFiles": { "zh": "上传 {count} 个文件…", "en": "Uploading {count} files…" },
  "DiscussionAttachments.unsupported": { "zh": "当前核心不支持讨论附件，请更新后重试。", "en": "Update core to use group attachments." },
  "DiscussionAttachments.longPaste": { "zh": "请先移除长文本附件，再切换讨论。", "en": "Remove the long paste attachment before switching to discussion." },
  "ChatImages.addFiles": {
    "zh": "添加文件",
    "en": "Add files"
  },
  "chatMentions.pastedText": {
    "zh": "粘贴的文本 · {lines} 行",
    "en": "Pasted text · {lines} {lines, plural, one {line} other {lines}}"
  },
  "composerFiles.pasteLost": {
    "zh": "长文本已失效，请删除附件并重新粘贴。",
    "en": "The long paste was lost when the app reopened; remove “Pasted text” and paste it again"
  },
  "composerFiles.pasteKeptAsText": {
    "zh": "长文本没能存成文件，已作为文字放进输入框",
    "en": "The long paste could not be kept as a file, so it went into the message as text"
  },
  "ChatImages.zoomIn": {
    "zh": "放大",
    "en": "Zoom in"
  },
  "ChatImages.copyImage": {
    "zh": "复制图片",
    "en": "Copy image"
  },
  "ChatImages.failedToCopyImage": {
    "zh": "图片复制失败",
    "en": "Failed to copy image"
  },
  "ChatImages.removeImage": {
    "zh": "删除图片",
    "en": "Remove image"
  },
  "ChatImages.uploadingImages": {
    "zh": "正在上传 {uploading} 张…",
    "en": "Uploading {uploading} {uploading, plural, one {image} other {images}}…"
  },
  "ChatMarkdown.fileNotFound": {
    "zh": "找不到文件：{value1}",
    "en": "File not found: {value1}"
  },
  "ChatMarkdown.preview": {
    "zh": "打开 {value1}{value2}",
    "en": "Open {value1}{value2}"
  },
  "ChatMarkdown.showIn": {
    "zh": "在{FILE_MANAGER}中显示 {value2}",
    "en": "Show {value2} in {FILE_MANAGER}"
  },
  "ChatMarkdown.imageIsNoLongerAvailable": {
    "zh": "图片不在了：{value1}",
    "en": "Image is no longer available: {value1}"
  },
  "ChatMarkdown.viewImage": {
    "zh": "查看图片 {value1}",
    "en": "View image {value1}"
  },
  "ChatMarkdown.image": {
    "zh": "图片：{value1}",
    "en": "Image: {value1}"
  },
  "ChatMarkdown.alertNote": {
    "zh": "说明",
    "en": "Note"
  },
  "ChatMarkdown.alertTip": {
    "zh": "提示",
    "en": "Tip"
  },
  "ChatMarkdown.alertImportant": {
    "zh": "重要",
    "en": "Important"
  },
  "ChatMarkdown.alertWarning": {
    "zh": "警告",
    "en": "Warning"
  },
  "ChatMarkdown.alertCaution": {
    "zh": "注意",
    "en": "Caution"
  },
  "ChatMentionMenu.categories": {"zh": "引用类型", "en": "Reference categories"},
  "ChatMentionMenu.files": {"zh": "文件", "en": "Files"},
  "ChatMentionMenu.planningTeam": {"zh": "只读协作", "en": "Read-only collaboration"},
  "ChatMentionMenu.projects": {"zh": "项目", "en": "Projects"},
  "ChatMentionMenu.conversations": {"zh": "会话", "en": "Conversations"},
  "ConversationReference.unavailable": {"zh": "引用的会话已删除或不可用", "en": "The referenced conversation was deleted or is unavailable"},
  "ChatMentionMenu.matchingResults": {"zh": "当前匹配数量", "en": "Current matching results"},
  "ChatMentionMenu.searching": {"zh": "正在查找…", "en": "Searching…"},
  "ChatMentionMenu.noProject": {"zh": "当前会话没有项目目录。", "en": "This conversation has no project folders."},
  "ChatMentionMenu.noMatches": {"zh": "没有匹配结果，试试其他关键词。", "en": "No matches. Try another search."},
  "ChatMentionMenu.project": {
    "zh": "项目",
    "en": "Project"
  },
  "ChatMentionMenu.navigateReferenceOpenFolderClose": {
    "zh": "{value1} 选择 {value5} 切换分类 {value2} 引用 {value3} 打开文件夹 {value4} 关闭",
    "en": "{value1} Navigate {value5} Category {value2} Reference {value3} Open folder {value4} Close"
  },
  "ChatHistory.turns": { "zh": "对话轮次", "en": "Conversation turns" },
  "ChatHistory.search": { "zh": "搜索轮次", "en": "Find turns" },
  "ChatHistory.loading": { "zh": "加载中…", "en": "Loading…" },
  "ChatHistory.retry": { "zh": "重试加载", "en": "Retry loading" },
  "ChatHistory.noTurns": { "zh": "无匹配轮次", "en": "No matching turns" },
  "ChatHistory.backgroundJobs": { "zh": "后台任务", "en": "Background jobs" },
  "ChatHistory.running": { "zh": "运行中", "en": "Running" },
  "ChatHistory.ended": { "zh": "已结束", "en": "Finished" },
  "ChatHistory.noOutput": { "zh": "无输出记录", "en": "No recorded output" },
  "ChatHistory.noJobs": { "zh": "暂无后台任务", "en": "No background jobs" },
  "ChatOptionsBar.off": {
    "zh": "关闭",
    "en": "Off"
  },
  "ChatOptionsBar.providerDefault": {
    "zh": "默认",
    "en": "Provider default"
  },
  "ChatOptionsBar.none": {
    "zh": "无",
    "en": "None"
  },
  "ChatOptionsBar.minimal": {
    "zh": "最低",
    "en": "Minimal"
  },
  "ChatOptionsBar.low": {
    "zh": "低",
    "en": "Low"
  },
  "ChatOptionsBar.medium": {
    "zh": "中",
    "en": "Medium"
  },
  "ChatOptionsBar.high": {
    "zh": "高",
    "en": "High"
  },
  "ChatOptionsBar.extraHigh": {
    "zh": "很高",
    "en": "Extra high"
  },
  "ChatOptionsBar.maximum": {
    "zh": "最高",
    "en": "Maximum"
  },
  "ChatOptionsBar.ultra": {
    "zh": "超高",
    "en": "Ultra"
  },
  "ChatOptionsBar.contextTokens": {
    "zh": "上下文 {value1} tokens",
    "en": "Context: {value1} {value1, plural, one {token} other {tokens}}"
  },
  "ChatOptionsBar.context": {
    "zh": "上下文 {value1}%（{value2} / {value3}）",
    "en": "Context: {value1}% ({value2} / {value3})"
  },
  "ChatOptionsBar.appliesWhenYouSendTheNextMessage": {
    "zh": "发下一条消息时按这个启动",
    "en": "Applies when you send the next message"
  },
  "PermissionPicker.ask": {"zh":"请求批准","en":"Ask for approval"},
  "PermissionPicker.askEach": {"zh":"操作前询问","en":"Ask before each action"},
  "PermissionPicker.askOutside": {"zh":"越界前询问","en":"Ask before going outside the project"},
  "PermissionPicker.automatic": {"zh":"自动批准","en":"Automatic approval"},
  "PermissionPicker.autoConfirm": {"zh":"项目内自动，越界确认","en":"Project edits automatic; confirm outside"},
  "PermissionPicker.autoRefuse": {"zh":"项目内自动，越界拒绝","en":"Project edits automatic; reject outside"},
  "PermissionPicker.fullAccess": {"zh":"完全访问","en":"Full access"},
  "PermissionPicker.fullAccessDescription": {"zh":"不受沙箱限制，无需确认","en":"No sandbox restrictions or approvals"},
  "PermissionPicker.plan": {"zh":"计划模式","en":"Plan mode"},
  "PermissionPicker.planDescription": {"zh":"先制定计划，确认后执行","en":"Plan first; execute after approval"},
  "PermissionPicker.readOnlyDescription": {"zh":"不修改文件","en":"Do not edit files"},
  "ChatOptionsBar.readOnly": {
    "zh": "只读",
    "en": "Read only"
  },
  "ChatOptionsBar.readOnlyCoordination": {
    "zh": "只读协调",
    "en": "Read-only coordination"
  },
  "ChatOptionsBar.useThisSquadSConfiguration": {
    "zh": "沿用本次团队配置",
    "en": "Use this team's configuration"
  },
  "ChatOptionsBar.changeModelAndReasoningEffortAfterThisTurn": {
    "zh": "回合结束后才能换模型和推理强度",
    "en": "Change model and reasoning effort after this turn ends"
  },
  "ChatOptionsBar.switchingPermission": {
    "zh": "正在切换权限…",
    "en": "Switching permissions…"
  },
  "ChatPicker.defaultModel": {
    "zh": "默认模型",
    "en": "Default model"
  },
  "ChatPicker.modelAndReasoningEffort": {
    "zh": "模型和推理强度",
    "en": "Model and reasoning effort"
  },
  "ChatPicker.model": {
    "zh": "模型：{modelLabel}{value2}",
    "en": "Model: {modelLabel}{value2}"
  },
  "ChatPicker.reasoningEffort": {
    "zh": "，推理强度：{effortLabel}",
    "en": ", reasoning effort: {effortLabel}"
  },
  "ChatPicker.reasoningEffort_373": {
    "zh": "推理强度",
    "en": "Reasoning effort"
  },
  "ChatPlan.implementPlanAskBeforeEachAction": {
    "zh": "按计划执行，请求批准",
    "en": "Implement plan, ask for approval"
  },
  "ChatPlan.implementPlanAcceptEditsAutomatically": {
    "zh": "按计划执行，自动批准",
    "en": "Implement plan, automatic approval"
  },
  "ChatPlan.continuePlanning": {
    "zh": "继续规划",
    "en": "Continue planning"
  },
  "ChatPlan.notExecuted": {
    "zh": "没有执行",
    "en": "Not executed"
  },
  "ChatPlan.automaticMode": {
    "zh": "自动判断",
    "en": "Automatic"
  },
  "ChatPlan.runSafeActionsDirectlyAskBeforeRiskyOnes": {
    "zh": "安全操作直接执行，风险操作需确认",
    "en": "Run safe actions directly; ask before risky ones"
  },
  "ChatPlan.acceptEditsAutomatically": {
    "zh": "自动批准",
    "en": "Automatic approval"
  },
  "ChatPlan.editFilesDirectlyAskBeforeRunningCommands": {
    "zh": "改文件不问，跑命令前问",
    "en": "Edit files directly; ask before running commands"
  },
  "ChatPlan.askEachTime": {
    "zh": "请求批准",
    "en": "Ask for approval"
  },
  "ChatPlan.askBeforeEditingFilesOrRunningCommands": {
    "zh": "改文件、跑命令前都问",
    "en": "Ask before editing files or running commands"
  },
  "Schedules.careful": {
    "zh": "稳妥",
    "en": "Careful"
  },
  "ChatPlan.allowEverything": {
    "zh": "完全访问",
    "en": "Full access"
  },
  "ChatPlan.askNothingUseOnlyWhenYouTrustThis": {
    "zh": "无需确认，仅用于可信任务",
    "en": "Ask nothing. Use only when you trust this task"
  },
  "ChatPlan.awaitingYourApproval": {
    "zh": "等你确认",
    "en": "Awaiting your approval"
  },
  "ChatPlan.implementPlan": {
    "zh": "按计划执行，{value1}",
    "en": "Implement plan, {value1}"
  },
  "ChatPlan.run": {
    "zh": "执行 · {value1}{value2}",
    "en": "Run · {value1}{value2}"
  },
  "ChatPlan.choosePermissionsForExecution": {
    "zh": "选择执行时的权限",
    "en": "Choose permissions for execution"
  },
  "ChatPlan.executionPermissions": {
    "zh": "执行时的权限",
    "en": "Execution permissions"
  },
  "ChatPlan.planAwaitingApprovalViewOnTheRightRespond": {
    "zh": "查看待确认计划",
    "en": "View plan awaiting approval"
  },
  "ChatPlan.planView": {
    "zh": "计划 · {value1} · 查看",
    "en": "Plan · {value1} · View"
  },
  "ChatPlan.implementPlan_396": {
    "zh": "按计划执行",
    "en": "Implement plan"
  },
  "ChatPlan.implementPlanAskBeforeEditingFilesOrRunning": {
    "zh": "按计划执行，改文件、跑命令前请求批准",
    "en": "Implement plan; ask for approval before editing files or running commands"
  },
  "ChatPlan.implementPlanAcceptFileEditsAutomatically": {
    "zh": "按计划执行，文件改动自动批准",
    "en": "Implement plan; automatic approval for file edits"
  },
  "ChatPlan.savePlanFirstExecuteAfterDependenciesFinish": {
    "zh": "保存计划，依赖完成后执行",
    "en": "Save plan first; execute after dependencies finish"
  },
  "ChatPlan.stopWithoutExecuting": {
    "zh": "不执行，先停下",
    "en": "Stop without executing"
  },
  "ChatPlan.execute": {
    "zh": "执行",
    "en": "Execute"
  },
  "ChatPlan.startSquadDevelopment": {
    "zh": "开始团队开发",
    "en": "Start team development"
  },
  "ChatPlan.savePlan": {
    "zh": "保存计划",
    "en": "Save plan"
  },
  "ChatPlan.stop": {
    "zh": "停下",
    "en": "Stop"
  },
  "ChatPlan.planAwaitingYourApproval": {
    "zh": "待确认{value1}{value2}{value3}{value4}",
    "en": "Awaiting approval{value1}{value2}{value3}{value4}"
  },
  "ChatPlan.fullPlanOnTheRight": {
    "zh": "完整计划在右侧",
    "en": "Full plan on the right"
  },
  "ChatPlan.viewFullPlanInInspector": {
    "zh": "查看计划",
    "en": "View plan"
  },
  "ChatPlan.assignToSquad": {
    "zh": "交给团队",
    "en": "Assign to team"
  },
  "ChatPlan.thisPlan": {
    "zh": "这份计划",
    "en": "This plan"
  },
  "ChatPlan.afterApprovalTheLeaderAssignsWorkToMembers": {
    "zh": "批准后，主持人按计划向「{value1}」派工。",
    "en": "After approval, the team lead assigns work to members of “{value1}” using this plan."
  },
  "ChatPlan.dependenciesAreUnfinishedSaveThePlanNowThen": {
    "zh": "依赖未完成",
    "en": "Dependencies unfinished"
  },
  "ChatPlan.collapse": {
    "zh": "收起",
    "en": "Collapse"
  },
  "ChatPlan.expandAll": {
    "zh": "展开全部",
    "en": "Expand all"
  },
  "ChatPlan.howToRespond": {
    "zh": "怎么回答",
    "en": "How to respond"
  },
  "ChatPlan.continuePlanningTellAgentWhatToChange": {
    "zh": "继续规划，说明需修改之处",
    "en": "Continue planning; tell Agent what to change"
  },
  "ChatPlan.continuePlanningWithCommentsAddMoreIfNeeded": {
    "zh": "继续规划：附 {value1} 条评论（可补充）",
    "en": "Continue planning with {value1} {value1, plural, one {comment} other {comments}}; add more if needed (optional)"
  },
  "ChatPlan.continuePlanningTellAgentWhatToChangeOptional": {
    "zh": "修改要求（可选）",
    "en": "Continue planning; tell Agent what to change (optional)"
  },
  "ChatPlan.assignPlanTo": {
    "zh": "交给「{value1}」按计划开发",
    "en": "Assign plan to “{value1}”"
  },
  "ChatPlan.squad": {
    "zh": "团队",
    "en": "Team"
  },
  "ChatPlan.savePlanFirstAssignToSquadLater": {
    "zh": "先保存计划，稍后再交给团队",
    "en": "Save plan first; assign to team later"
  },
  "ChatPlan.copyMarkdown": {
    "zh": "复制 Markdown",
    "en": "Copy Markdown"
  },
  "ChatPlan.downloadMarkdown": {
    "zh": "下载 Markdown",
    "en": "Download Markdown"
  },
  "ChatPlan.agentHasNotProposedAPlanYet": {
    "zh": "Agent 还没有提出计划。",
    "en": "Agent has not proposed a plan yet."
  },
  "ChatPlan.planVersions": {
    "zh": "计划的版本",
    "en": "Plan versions"
  },
  "ChatPlan.version": {
    "zh": "第 {version} 版",
    "en": "Version {version}"
  },
  "ChatPlan.version_427": {
    "zh": "第 {value1} 版 · {value2}",
    "en": "Version {value1} · {value2}"
  },
  "ChatPlan.confirmBelowTheChat": {
    "zh": " · 在对话下方确认",
    "en": " · Confirm below the chat"
  },
  "ChatPlan.comments": {
    "zh": "{comments} 条评论{value2}",
    "en": "{comments} {comments, plural, one {comment} other {comments}}{value2}"
  },
  "ChatPlan.chooseContinuePlanningBelowToSendThemTo": {
    "zh": "，选「继续规划」发送",
    "en": "; choose “Continue planning” below to send them to Agent"
  },
  "ChatPlan.inTheComposerSendThemSoAgentCan": {
    "zh": "，发送后按评论修改",
    "en": "; in the composer, send them so Agent can revise"
  },
  "ChatPlan.thisPlanIsEmpty": {
    "zh": "这份计划是空的。",
    "en": "This plan is empty."
  },
  "ChatPreviewCard.viewImage": {
    "zh": "查看图片 {label}",
    "en": "View image {label}"
  },
  "ChatPreviewSet.images": {
    "zh": "{count} 张图片",
    "en": "{count} {count, plural, one {image} other {images}}"
  },
  "ChatPreviewSet.pages": {
    "zh": "{count} 个页面",
    "en": "{count} {count, plural, one {page} other {pages}}"
  },
  "ChatPreviewSet.files": {
    "zh": "{count} 个文件",
    "en": "{count} {count, plural, one {file} other {files}}"
  },
  "ChatPreviewSet.layout": {
    "zh": "排列方式",
    "en": "Layout"
  },
  "ChatPreviewSet.sideBySide": {
    "zh": "并排",
    "en": "Side by side"
  },
  "ChatPreviewSet.wipe": {
    "zh": "滑块",
    "en": "Slider"
  },
  "ChatPreviewSet.oneAtATime": {
    "zh": "切换",
    "en": "One at a time"
  },
  "ChatPreviewSet.tiled": {
    "zh": "平铺",
    "en": "Tiled"
  },
  "ChatPreviewSet.more": {
    "zh": "更多",
    "en": "More"
  },
  "ChatPreviewSet.position": {
    "zh": "{index} / {count}",
    "en": "{index} of {count}"
  },
  "ChatPreviewCard.reload": {
    "zh": "重新加载",
    "en": "Reload"
  },
  "ChatPreviewCard.openInBrowser": {
    "zh": "在浏览器中打开",
    "en": "Open in browser"
  },
  "ChatPreviewCard.openAtFullSizeInTheBuiltIn": {
    "zh": "在内置浏览器里打开，全尺寸，Agent 也能看到这个标签页",
    "en": "Open at full size in the built-in browser. Agent can see this tab too"
  },
  "ChatPreviewCard.showFile": {
    "zh": "显示文件",
    "en": "Show file"
  },
  "ChatPreviewCard.couldNotDisplayThisFile": {
    "zh": "没能展示这个文件。",
    "en": "Could not display this file."
  },
  "ChatPreviewCard.preparingPreview": {
    "zh": "正在准备预览…",
    "en": "Preparing preview…"
  },
  "ChatProjects.thisCoreCannotChangeConversationProjectsYet": {
    "zh": "当前核心不支持更改会话项目",
    "en": "This core cannot change conversation projects yet"
  },
  "ChatProjects.changeTaskProjectsInTaskDetails": {
    "zh": "任务的项目在任务详情里改",
    "en": "Change task projects in task details"
  },
  "ChatProjects.appliesWhenTheMenuClosesAgentRestartsIn": {
    "zh": "关闭菜单应用，随后重启智能体",
    "en": "Applies on close; restarts the agent"
  },
  "ChatProjects.conversationProjects": {
    "zh": "会话的项目：{value1}",
    "en": "Conversation projects: {value1}"
  },
  "ChatProjects.primaryProject": {
    "zh": "主项目：{primary}",
    "en": "Primary project: {primary}"
  },
  "ChatProjects.conversationProjects_445": {
    "zh": "会话的项目",
    "en": "Conversation projects"
  },
  "ChatProjects.primaryProjectFixedAfterConversationStarts": {
    "zh": "主项目 · 会话开始后固定",
    "en": "Primary project · Fixed after conversation starts"
  },
  "ChatProjects.additionalProjects": {
    "zh": "其他项目",
    "en": "Additional projects"
  },
  "ChatProjects.chooseFolder": {
    "zh": "选择文件夹…",
    "en": "Choose folder…"
  },
  "ChatProjects.noRecentProjects": {
    "zh": "没有最近用过的项目",
    "en": "No recent projects"
  },
  "ChatQuoteCards.quotedPassage": {
    "zh": "引用的段落",
    "en": "Quoted passage"
  },
  "ChatQuoteCards.commentOnThisPassageOptional": {
    "zh": "对这段说点什么（可不填）",
    "en": "Comment on this passage (optional)"
  },
  "ChatQuoteCards.commentOnThisQuote": {
    "zh": "对这段引用的说明",
    "en": "Comment on this quote"
  },
  "ChatQuoteCards.removeQuote": {
    "zh": "移除这段引用",
    "en": "Remove quote"
  },
  "ChatQuoteCards.remove": {
    "zh": "移除",
    "en": "Remove"
  },
  "ChatRequestCards.allowForThisConversation": {
    "zh": "本会话都允许",
    "en": "Allow for this conversation"
  },
  "ChatRequestCards.allowOnce": {
    "zh": "允许一次",
    "en": "Allow once"
  },
  "ChatRequestCards.allowInThisConversation": {
    "zh": "本会话允许",
    "en": "Allow in this conversation"
  },
  "ChatRequestCards.allowSiteAlways": {"zh": "始终允许这个网站", "en": "Always allow this site"},
  "ChatRequestCards.allowedSiteAlways": {"zh": "已允许，所有会话都不再询问这个网站", "en": "Allowed in every conversation from now on"},
  "SettingsPage.alwaysAllowedSites": {"zh": "始终允许的网站", "en": "Always allowed sites"},
  "SettingsPage.alwaysAllowedSitesDescription": {"zh": "无需逐次确认；可在确认卡中添加。", "en": "No approval needed; add sites from the confirmation card."},
  "SettingsPage.noAlwaysAllowedSites": {"zh": "还没有", "en": "None yet"},
  "SettingsPage.siteAllowedAgo": {"zh": "{ago}允许", "en": "Allowed {ago}"},
  "SettingsPage.removeSite": {"zh": "移除", "en": "Remove"},
  "ChatRequestCards.runOnce": {
    "zh": "运行这一次",
    "en": "Run once"
  },
  "ChatRequestCards.allowTerminalCommandsForThisConversation": {
    "zh": "本会话都允许在终端运行",
    "en": "Allow terminal commands for this conversation"
  },
  "ChatRequestCards.allowedDoNotAskAgainInThisConversation": {
    "zh": "已允许，本会话不再询问",
    "en": "Allowed; do not ask again in this conversation"
  },
  "ChatRequestCards.cancelled": {
    "zh": "已取消",
    "en": "Cancelled"
  },
  "ChatRequestCards.agentAsksAnswerBelow": {
    "zh": "待回答：{value1}",
    "en": "Awaiting answer: {value1}"
  },
  "ChatRequestCards.approvalNeededRespondBelow": {
    "zh": "待确认：{what}",
    "en": "Awaiting approval: {what}"
  },
  "ChatRequestCards.agentWantsToOpen": {
    "zh": "请求打开 {value1}",
    "en": "Agent wants to open {value1}"
  },
  "ChatRequestCards.agentWantsToRunInTheTerminal": {
    "zh": "请求在终端运行 {value1}",
    "en": "Agent wants to run {value1} in the terminal"
  },
  "ChatRequestCards.approvalNeeded": {
    "zh": "需要你确认：{value1}",
    "en": "Approval needed: {value1}"
  },
  "ChatRequestCards.whyAgentIsAsking": {
    "zh": "请求原因：{value1}",
    "en": "Why Agent is asking: {value1}"
  },
  "ChatRequestCards.runInATabInAntumiSTerminal": {
    "zh": "在内置终端新标签运行，可查看输出或停止。{value1}",
    "en": "Run in a tab in Curia's terminal panel. You can see output and stop it anytime.{value1}"
  },
  "ChatRequestCards.directory": {
    "zh": "目录：{value1}",
    "en": "Directory: {value1}"
  },
  "ChatRequestCards.denyWithAReason": {
    "zh": "拒绝，并说明理由",
    "en": "Deny with a reason"
  },
  "ChatRequestCards.denyAndTellAgentWhyOptional": {
    "zh": "拒绝原因（可选）",
    "en": "Deny and tell Agent why (optional)"
  },
  "ChatRequestCards.noRuleCanBeSavedForThisRequest": {
    "zh": "此请求无法保存规则，同类调用仍需确认；可在输入框下方调整权限。",
    "en": "No rule can be saved for this request. Similar calls will ask again. Change the permission mode below the composer to reduce prompts."
  },
  "ChatRequestCards.question": {
    "zh": "问题",
    "en": "Question"
  },
  "ChatRequestCards.additionalNotes": {
    "zh": "✎ 补充说明{value1}",
    "en": "✎ Additional notes{value1}"
  },
  "ChatRequestCards.replyDirectly": {
    "zh": "⇄ 直接回复{value1}",
    "en": "⇄ Reply directly{value1}"
  },
  "ChatRequestCards.agentHasNotPausedYourAnswerWillBe": {
    "zh": "智能体未暂停 · 回答将作为消息发送",
    "en": "Agent has not paused · Your answer will be sent as a message"
  },
  "ChatRequestCards.additionalNotesForAgentAppendedToEachAnswer": {
    "zh": "补充说明，附于每个回答后；Enter 提交，Shift+Enter 换行",
    "en": "Additional notes for Agent, appended to each answer. Enter to submit, Shift+Enter for a new line"
  },
  "ChatRequestCards.additionalNotes_480": {
    "zh": "补充说明",
    "en": "Additional notes"
  },
  "ChatRequestCards.replyDirectly_482": {
    "zh": "直接回复",
    "en": "Reply directly"
  },
  "ChatRequestCards.selectMultiple": {
    "zh": "可多选",
    "en": "Select multiple"
  },
  "ChatRequestCards.otherWriteYourOwn": {
    "zh": "其他，自己填写",
    "en": "Other, write your own"
  },
  "ChatRequestCards.otherAnswerFor": {
    "zh": "{value1} 的其他回答",
    "en": "Other answer for {value1}"
  },
  "ChatRequestCards.skip": {
    "zh": "不回答{value1}",
    "en": "Skip{value1}"
  },
  "ChatRequestCards.previous": {
    "zh": "上一个",
    "en": "Previous"
  },
  "ChatRequestCards.submit": {
    "zh": "提交{value1}",
    "en": "Submit{value1}"
  },
  "ChatRequestCards.questionsUnanswered": {
    "zh": "还有 {unanswered} 项未回答",
    "en": "{unanswered} {unanswered, plural, one {question} other {questions}} unanswered"
  },
  "ChatRequestCards.next": {
    "zh": "下一个",
    "en": "Next"
  },
  "ChatRequestCards.answeredQuestions": {
    "zh": "{count} 个问题",
    "en": "Questions: {count}"
  },
  "ChatRequestCards.answeredQuestion": {
    "zh": "回答了问题",
    "en": "Answered question"
  },
  "ChatRequestCards.answeredWithoutSelectingOptions": {
    "zh": "没有用选项回答",
    "en": "Answered without selecting options"
  },
  "ChatRequestCards.skippedQuestions": {
    "zh": "没有回答这 {count} 个问题",
    "en": "Skipped {count} {count, plural, one {question} other {questions}}"
  },
  "ChatRequestCards.skippedQuestion": {
    "zh": "没有回答这个问题",
    "en": "Skipped question"
  },
  "ChatRequestCards.customAnswer": {
    "zh": "自填",
    "en": "Custom answer"
  },
  "ChatSubagents.stillRunningItsReportWillAppearHereWhen": {
    "zh": "还在进行，回来后这里会有它的报告",
    "en": "Still running. Its report will appear here when it returns"
  },
  "ChatSubagents.unfinished": {
    "zh": "没有完成",
    "en": "Unfinished"
  },
  "ChatSubagents.done": {
    "zh": "完成",
    "en": "Done"
  },
  "ChatSubagents.took": {
    "zh": "用了 {value1}",
    "en": "Took {value1}"
  },
  "ChatSubagents.tookS": {
    "zh": "用了 {value1} 秒",
    "en": "Took {value1}s"
  },
  "ChatSubagents.tools": {
    "zh": "{value1} 工具",
    "en": "{value1} {value1, plural, one {tool} other {tools}}"
  },
  "ChatSubagents.subAgent": {
    "zh": "子智能体: {value1}",
    "en": "Sub-agent: {value1}"
  },
  "ChatSubagents.instructions": {
    "zh": "指令",
    "en": "Instructions"
  },
  "ChatSubagents.result": {
    "zh": "结果",
    "en": "Result"
  },
  "ChatSubagents.stillRunning": {
    "zh": "还在进行…",
    "en": "Still running…"
  },
  "ChatSubagents.noResult": {
    "zh": "没有结果",
    "en": "No result"
  },
  "ChatSubagents.mainAgent": {
    "zh": "主 Agent",
    "en": "Main Agent"
  },
  "ChatSubagents.dispatched": {
    "zh": "派出 {value1} 个{value2}{value3}",
    "en": "Dispatched {value1} {value2}{value3}"
  },
  "ChatSubagents.running": {
    "zh": " · {running} 个进行中",
    "en": " · {running} running"
  },
  "ChatSubagents.unfinished_512": {
    "zh": " · {broken} 个没有完成",
    "en": " · {broken} unfinished"
  },
  "ChatTodos.currentStep": {
    "zh": "当前步骤",
    "en": "Current step"
  },
  "ChatTodos.allStepsCompleted": {
    "zh": "全部步骤已完成",
    "en": "All steps completed"
  },
  "ChatTodos.completed": {
    "zh": "已完成",
    "en": "Completed"
  },
  "ChatTodos.inProgress": {
    "zh": "进行中",
    "en": "In progress"
  },
  "ChatTodos.notStarted": {
    "zh": "未开始",
    "en": "Not started"
  },
  "ChatTodos.agentToDos": {
    "zh": "Agent 的待办",
    "en": "Agent to-dos"
  },
  "ChatToolCard.failed": {
    "zh": "失败",
    "en": "Failed"
  },
  "ChatToolCard.interrupted": {
    "zh": "已中断",
    "en": "Interrupted"
  },
  "ChatToolCard.moreCharacters": {
    "zh": "{value1}\n…（还有 {value2} 字）",
    "en": "{value1}\n…({value2} more characters)"
  },
  "ChatToolCard.exitCode": {
    "zh": "退出码 {code}",
    "en": "Exit code {code}"
  },
  "ChatToolCard.create": {
    "zh": "新建 ",
    "en": "Create "
  },
  "ChatToolCard.delete": {
    "zh": "删除 ",
    "en": "Delete "
  },
  "ChatToolCard.toolInput": {"zh": "输入", "en": "Input"},
  "ChatToolCard.toolOutput": {"zh": "输出", "en": "Output"},
  "ChatToolCard.edit": {
    "zh": "编辑:",
    "en": "Edit:"
  },
  "ChatToolCard.times": {
    "zh": " · {value1} 次",
    "en": " · {value1} {value1, plural, one {time} other {times}}"
  },
  "ChatToolCard.attempt": {
    "zh": "第 {value1} 次{value2}{value3}",
    "en": "Attempt {value1}{value2}{value3}"
  },
  "ChatToolCard.errors": {
    "zh": "{value1} 项异常",
    "en": "{value1} errors"
  },
  "ChatToolCard.denied": {
    "zh": "{value1} 项已拒绝",
    "en": "{value1} denied"
  },
  "ChatToolCard.interrupted_530": {
    "zh": "{value1} 项已中断",
    "en": "{value1} interrupted"
  },
  "ChatToolCard.viewInTerminalPanel": {
    "zh": "在终端查看",
    "en": "View in terminal"
  },
  "ChatUsageLimit.quotaExhaustedResuming": {
    "zh": "额度已用完 · 正在继续…",
    "en": "Quota exhausted · Resuming…"
  },
  "ChatUsageLimit.quotaExhaustedResumed": {
    "zh": "额度恢复后继续",
    "en": "Resumed after quota reset"
  },
  "ChatUsageLimit.quotaExhaustedResumedAt": {
    "zh": "额度恢复后于{value1}继续",
    "en": "Resumed at {value1} after quota reset"
  },
  "ChatUsageLimit.quotaExhaustedAutoResumeAt": {
    "zh": "额度已用完 · 将在{value1} 自动继续",
    "en": "Quota exhausted · Auto-resume at {value1}"
  },
  "ChatUsageLimit.quotaRestored": {
    "zh": "额度已恢复",
    "en": "Quota restored"
  },
  "ChatUsageLimit.quotaExhausted": {
    "zh": "额度已用完",
    "en": "Quota exhausted"
  },
  "ChatUsageLimit.quotaExhaustedResets": {
    "zh": "额度已用完 · {value1} 恢复",
    "en": "Quota exhausted · Resets {value1}"
  },
  "ChatUsageLimit.retrying": {
    "zh": "正在重试…",
    "en": "Retrying…"
  },
  "ChatUsageLimit.willResumeAsScheduledUnattendedInMode": {
    "zh": "将按预约{value1}继续，以「{value2}」无人值守运行",
    "en": "Will resume {value1} as scheduled, unattended in “{value2}” mode"
  },
  "ChatUsageLimit.at": {
    "zh": "在{value1} ",
    "en": "at {value1} "
  },
  "ChatUsageLimit.whenQuotaResets": {
    "zh": "在额度恢复后",
    "en": "when quota resets"
  },
  "ChatUsageLimit.willAutoResumeAt": {
    "zh": "将在{value1} 自动继续",
    "en": "Will auto-resume at {value1}"
  },
  "ChatUsageLimit.quotaResets": {
    "zh": "额度将在{value1} 恢复",
    "en": "Quota resets {value1}"
  },
  "ChatUsageLimit.quotaResetTimeIsUnknown": {
    "zh": "还不知道额度什么时候恢复",
    "en": "Quota reset time is unknown"
  },
  "ChatUsageLimit.conversationQuotaExhausted": {
    "zh": "会话额度已用完",
    "en": "Conversation quota exhausted"
  },
  "ChatUsageLimit.autoResumeStopped": {
    "zh": "连续 3 次自动续跑都又撞上额度，中间没有一轮跑完，已停止自动续跑。可以稍后手动重试，或重新勾选自动继续。",
    "en": "Three automatic resumes in a row ran back into the limit with no turn finishing between them, so automatic resuming stopped. Retry later, or tick auto-resume again."
  },
  "ChatUsageLimit.lastResumeFailed": {
    "zh": "上次没能继续：{value1}",
    "en": "Last resume failed: {value1}"
  },
  "ChatUsageLimit.autoResumeWhenQuotaResets": {
    "zh": "{value1}额度恢复后自动继续",
    "en": "{value1}Auto-resume when quota resets"
  },
  "ChatUsageLimit.retryNow": {
    "zh": "立即重试",
    "en": "Retry now"
  },
  "ChatWorking.runningTools": {
    "zh": "运行工具",
    "en": "Running tools"
  },
  "ChatWorking.writingReply": {
    "zh": "写回复",
    "en": "Writing reply"
  },
  "ChatWorking.waitingForYourAnswer": {
    "zh": "等你回答",
    "en": "Waiting for your answer"
  },
  "ChatWorking.processing": {
    "zh": "处理",
    "en": "Processing"
  },
  "ChatWorking.subAgents": {
    "zh": "{value1} 个子智能体",
    "en": "{value1} sub-agents"
  },
  "ChatWorking.commands": {
    "zh": "{value1} 个命令",
    "en": "{value1} {value1, plural, one {command} other {commands}}"
  },
  "ChatWorking.background": {
    "zh": "后台：{out}",
    "en": "Background: {out}"
  },
  "ChatWorking.runningInBackground": {
    "zh": "后台运行中：{out}",
    "en": "Running in background: {out}"
  },
  "CommitMessageButton.useThisAgentSSmallModelToDraft": {
    "zh": "让这个 Agent 用小模型根据改动写，写好后再看一眼",
    "en": "This Agent's small model drafts a message from the changes, for you to review"
  },
  "CommitMessageButton.generating": {
    "zh": "正在生成…",
    "en": "Generating…"
  },
  "CommitMessageButton.generateCommitMessage": {
    "zh": "生成提交信息",
    "en": "Generate message"
  },
  "ConversationActions.onlyWasFoundOnThisComputerInstallAnother": {
    "zh": "这台电脑上只找到了 {value1}。装好另一个外部智能体后，在 设置 → 智能体 里重新检测，就可以移交了。",
    "en": "Only {value1} was found on this computer. Install another external agent and scan again in Settings → Agents to enable handoffs."
  },
  "ConversationActions.deleteThisConversationAndItsChatHistoryProject": {
    "zh": "删除这条会话及其聊天记录？项目目录或 Curia 托管目录都会保留，不会改动其中的文件。",
    "en": "Delete this conversation and its chat history? Project and Curia-managed directories and their files will be kept."
  },
  "ConversationActions.actionsForConversation": {
    "zh": "会话「{value1}」的操作",
    "en": "Actions for conversation “{value1}”"
  },
  "ConversationActions.openInRightSplitPane": {
    "zh": "在右侧分屏打开",
    "en": "Open in right split pane"
  },
  "ConversationActions.openInOtherPane": {
    "zh": "在另一列打开",
    "en": "Open in other pane"
  },
  "ConversationActions.click": {
    "zh": "{PRIMARY_KEY_LABEL} 点击",
    "en": "{PRIMARY_KEY_LABEL} click"
  },
  "ConversationActions.unpin": {
    "zh": "取消置顶",
    "en": "Unpin"
  },
  "ConversationActions.pin": {
    "zh": "置顶",
    "en": "Pin"
  },
  "ConversationList.renameProject": {
    "zh": "重命名项目",
    "en": "Rename project"
  },
  "ConversationList.projectName": {
    "zh": "项目名称",
    "en": "Project name"
  },
  "CredentialText.hide": {
    "zh": "隐藏密钥",
    "en": "Hide credential"
  },
  "CredentialText.show": {
    "zh": "显示密钥",
    "en": "Show credential"
  },
  "ConversationActions.export": {
    "zh": "导出会话",
    "en": "Export conversation"
  },
  "ConversationActions.exportFull": {
    "zh": "导出完整会话（含关联会话）",
    "en": "Export full conversation (includes related chats)"
  },
  "ConversationActions.exportBranch": {
    "zh": "导出当前会话",
    "en": "Export this conversation"
  },
  "ConversationActions.exportDeliverables": {
    "zh": "导出文件与附件",
    "en": "Export files and attachments"
  },
  "ConversationActions.delivery": {"zh": "交付文件", "en": "Deliverable"},
  "ConversationActions.attachment": {"zh": "附件", "en": "Attachment"},
  "ConversationActions.image": {"zh": "图片", "en": "Image"},
  "ConversationActions.exportFilesHint": {"zh": "导出所选文件？仅包含勾选的文件和清单，不含聊天记录。请核对文件内容，未能打包的文件会在清单中注明原因。", "en": "Export selected files? Only checked files and a manifest will be included. No transcript is saved. Check the files for sensitive content. The manifest lists any files that could not be included."},
  "ConversationActions.exportFullHint": {"zh": "导出完整会话？包含当前及关联会话的消息原文、工具记录和所选文件，可能含敏感信息。取消勾选只排除文件本身。", "en": "Export full conversation? Includes messages, tool records and selected files from this and related chats. They may contain sensitive data. Unchecking a file only excludes its contents."},
  "ConversationActions.exportBranchHint": {"zh": "导出当前会话？包含本会话的消息原文、工具记录和所选文件，可能含敏感信息。取消勾选只排除文件本身。", "en": "Export this conversation? Includes the original messages, tool records and selected files. They may contain sensitive data. Unchecking a file only excludes its contents."},
  "ConversationActions.exportLegacyHint": {"zh": "旧版服务仍会附带提问和工具记录，可能含敏感信息，也无法选择交付文件。仍要导出？", "en": "This older server includes prompts and tool records that may contain sensitive data. It cannot select deliverables. Export anyway?"},
  "ConversationActions.exportNoFiles": {"zh": "当前会话没有可导出的文件或附件。", "en": "There are no files or attachments to export in this conversation."},
  "ConversationActions.exportSensitiveHint": {
    "zh": "归档含聊天原文，可能含敏感信息。仍要导出？",
    "en": "The archive keeps the chat verbatim and may contain sensitive information. Export anyway?"
  },
  "ConversationActions.rename": {
    "zh": "重命名",
    "en": "Rename"
  },
  "ConversationActions.copySessionId": {
    "zh": "复制 Session ID",
    "en": "Copy session ID"
  },
  "ConversationActions.newWithSameConfiguration": {
    "zh": "沿用配置开新会话",
    "en": "New conversation with same settings"
  },
  "ConversationActions.handOff": {
    "zh": "移交…",
    "en": "Hand off…"
  },
  "ConversationActions.stopConversation": {
    "zh": "停止会话",
    "en": "Stop conversation"
  },
  "ConversationActions.archive": {
    "zh": "归档",
    "en": "Archive"
  },
  "ConversationActions.waitUntilTheAgentFinishesThisTurn": {
    "zh": "等 Agent 这一轮结束",
    "en": "Wait until the Agent finishes this turn"
  },
  "ConversationActions.deleteConversation": {
    "zh": "删除会话",
    "en": "Delete conversation"
  },
  "ConversationBranches.switchedToAgentWillBeNotifiedWithYour": {
    "zh": "已切到 {branch}，下一条消息会告诉 Agent。",
    "en": "Switched to {branch}. Agent will be notified with your next message."
  },
  "ConversationBranches.thereAreUncommittedChangesCommitOrStashThem": {
    "zh": "有 {value1} 个未提交的改动，先提交或暂存再切换。",
    "en": "There are {value1} uncommitted changes. Commit or stash them before switching."
  },
  "ConversationBranches.alsoUseThisDirectoryAndWillSeeDifferent": {
    "zh": "{value1}也在用这个目录，切换后它们看到的文件也会变。",
    "en": "{value1} also use this directory and will see different files after switching."
  },
  "ConversationBranches.conversation": {
    "zh": "会话「{title}」",
    "en": "Conversation “{title}”"
  },
  "ConversationBranches.searchBranches": {
    "zh": "搜索分支",
    "en": "Search branches"
  },
  "ConversationBranches.in": {
    "zh": "在 {value1} 里",
    "en": "In {value1}"
  },
  "BranchHolder.inMainFolder": {
    "zh": "在主目录里",
    "en": "In the main folder"
  },
  "BranchHolder.inConversation": {
    "zh": "在会话「{title}」里",
    "en": "In “{title}”"
  },
  "BranchHolder.inArchivedConversation": {
    "zh": "在已归档的会话「{title}」里",
    "en": "In archived “{title}”"
  },
  "BranchHolder.heldByConversation": {
    "zh": "「{branch}」正在会话「{title}」的 worktree 里使用，不能同时在这里切换。打开那个会话，等 Agent 停止后，将它切到其他分支，再回来选择这个分支。",
    "en": "{branch} is in use in the worktree of “{title}” and cannot be checked out here too. Open that conversation, wait for its Agent to stop, switch it to another branch, then select this branch here."
  },
  "BranchHolder.heldByArchivedConversation": {
    "zh": "「{branch}」仍被已归档会话「{title}」的 worktree 占用，归档不会释放分支。打开那个会话，将它切到其他分支，再回来选择这个分支。",
    "en": "{branch} is still checked out in the worktree of archived “{title}”; archiving does not release the branch. Open that conversation, switch it to another branch, then select this branch here."
  },
  "BranchHolder.heldByMainFolder": {
    "zh": "「{branch}」正在仓库主目录里检出，git 不允许同一个分支同时在两个地方检出。先在主目录切到别的分支，这里才能切过去。",
    "en": "{branch} is checked out in the repository's main folder, and git checks a branch out in one place at a time. Switch the main folder to another branch first."
  },
  "BranchHolder.heldElsewhere": {
    "zh": "「{branch}」已在另一个 worktree 里使用：{folder}。在终端进入这个目录，先提交或暂存未提交的改动，再用 git switch <其他分支名> 切到其他分支，之后即可在这里选择这个分支。",
    "en": "{branch} is checked out in another worktree: {folder}. Open that directory in a terminal, commit or stash any uncommitted changes, then run git switch <other-branch-name> to switch it to another branch. You can then select this branch here."
  },
  "ConversationBranches.noMatchingBranches": {
    "zh": "没有匹配的分支",
    "en": "No matching branches"
  },
  "ConversationBranches.newBranchNameEGFixLogin": {
    "zh": "新分支名，如 fix/login",
    "en": "New branch name, e.g. fix/login"
  },
  "ConversationBranches.newBranchName": {
    "zh": "新分支名",
    "en": "New branch name"
  },
  "ConversationBranches.createAndSwitch": {
    "zh": "创建并切换",
    "en": "Create and switch"
  },
  "ConversationBranches.branchFromTheCurrentCommitCarryingUncommittedChanges": {
    "zh": "从当前提交拉出，未提交的改动会一起带过去。",
    "en": "Branch from the current commit, carrying uncommitted changes with you."
  },
  "ConversationBranches.commitMessageTitleOnTheFirstLineBlank": {
    "zh": "提交信息：第一行是标题，空一行再写说明。留空则由 Agent 用小模型写好后直接提交",
    "en": "Commit message: a title, a blank line, then details. Leave it empty and the Agent's small model writes one and commits"
  },
  "ConversationBranches.commitMessageTitleOnTheFirstLineBlank_595": {
    "zh": "提交信息：第一行是标题，空一行再写详细说明",
    "en": "Commit message: a title, a blank line, then details"
  },
  "ConversationBranches.commitMessage": {
    "zh": "提交信息",
    "en": "Commit message"
  },
  "ConversationBranches.commitAllChangesInThisRepositoryWithoutAn": {
    "zh": "提交这个仓库里的全部改动{value1}，没有 upstream 时推到 origin 并跟踪它。",
    "en": "Commits every change in this repository{value1}. A branch with no upstream is pushed to origin and tracks it."
  },
  "ConversationBranches.commitPushAlsoPushesTheCurrentBranch": {
    "zh": "；Commit & Push 再接着推送当前分支",
    "en": "; Commit & Push then pushes the current branch"
  },
  "ConversationBranches.thenPushTheCurrentBranch": {
    "zh": "，并推送当前分支",
    "en": ", then pushes the current branch"
  },
  "ConversationBranches.pushCommitsOnTo": {
    "zh": "把 {value1} 上的 {value2} 个提交推送到 {value3}。",
    "en": "Push {value2} {value2, plural, one {commit} other {commits}} on {value1} to {value3}."
  },
  "ConversationBranches.hasNoUpstreamItWillPushToOrigin": {
    "zh": "{value1} 还没有 upstream，会推送到 origin 并跟踪它。",
    "en": "{value1} has no upstream. It will push to origin and track it."
  },
  "ConversationBranches.uncommittedChangesWillNotBePushed": {
    "zh": "还有 {value1} 个未提交的改动，不会被推送。",
    "en": "{value1} uncommitted changes will not be pushed."
  },
  "ConversationBranches.switchBranch": {
    "zh": "切换分支",
    "en": "Switch branch"
  },
  "ConversationBranches.newBranch": {
    "zh": "新建分支",
    "en": "New branch"
  },
  "ConversationBranches.currentlyOn": {
    "zh": " · 当前在 {value1}",
    "en": " · Currently on {value1}"
  },
  "ConversationBranches.committedAndPushedTo": {
    "zh": "已提交 {value1}「{value2}」并推送到 {value3}。",
    "en": "Committed {value1} “{value2}” and pushed to {value3}."
  },
  "ConversationBranches.committedNotPushedYet": {
    "zh": "已提交 {value1}「{value2}」，还没推送。",
    "en": "Committed {value1} “{value2}”, not pushed yet."
  },
  "ConversationBranches.committedAndPushedTo_608": {
    "zh": "已提交 {value1} 并推送到 {value2}。",
    "en": "Committed {value1} and pushed to {value2}."
  },
  "ConversationBranches.committedNotPushedYet_609": {
    "zh": "已提交 {value1}，还没推送。",
    "en": "Committed {value1}, not pushed yet."
  },
  "ConversationBranches.pushedTo": {
    "zh": "已把 {value1} 推送到 {value2}。",
    "en": "Pushed {value1} to {value2}."
  },
  "ConversationBranches.noCurrentBranch": {
    "zh": "当前没有分支",
    "en": "No current branch"
  },
  "ConversationBranches.noChangesToCommit": {
    "zh": "没有可以提交的改动",
    "en": "No changes to commit"
  },
  "ConversationBranches.noCommitsToPush": {
    "zh": "没有要推送的提交",
    "en": "No commits to push"
  },
  "ConversationBranches.switch": {
    "zh": "{value1}切换",
    "en": "{value1}Switch"
  },
  "ConversationBranches.new": {
    "zh": "{value1}新建",
    "en": "{value1}New"
  },
  "ConversationBranches.writingCommitMessageThenCommitting": {
    "zh": "正在写提交信息，写好就提交…",
    "en": "Writing commit message, then committing…"
  },
  "ConversationBranches.switching": {
    "zh": "正在切换到 {branch}…",
    "en": "Switching to {branch}…"
  },
  "ConversationBranches.pushing": {
    "zh": "正在推送 {value1}…",
    "en": "Pushing {value1}…"
  },
  "ConversationChat.totalTokens": {
    "zh": " · 总 {value1} tokens",
    "en": " · Total {value1} {value1, plural, one {token} other {tokens}}"
  },
  "ConversationChat.resumedAfterBackgroundCommand": {
    "zh": "后台命令结束后继续，",
    "en": "Resumed after background command, "
  },
  "ConversationChat.resumedAfterSubAgentReturned": {
    "zh": "子智能体 回来后继续，",
    "en": "Resumed after sub-agent returned, "
  },
  "ConversationChat.autoResumed": {
    "zh": "自动继续，",
    "en": "Auto-resumed, "
  },
  "ConversationChat.completed": {
    "zh": "{why}完成{took}",
    "en": "{why}completed{took}"
  },
  "ConversationChat.interrupted": {
    "zh": "{why}已中断{took}{value3}",
    "en": "{why}interrupted{took}{value3}"
  },
  "ConversationChat.failed": {
    "zh": "{why}失败{took}{value3}",
    "en": "{why}failed{took}{value3}"
  },
  "ConversationChat.readOnlyPlanning": {
    "zh": " · 只读规划",
    "en": " · Read-only planning"
  },
  "ConversationChat.runningInWorktree": {
    "zh": " · 在 worktree 里执行",
    "en": " · Running in worktree"
  },
  "ConversationChat.attempt": {
    "zh": " · 第 {value1} 次尝试",
    "en": " · Attempt {value1}"
  },
  "ConversationChat.thinking": {
    "zh": "思考中",
    "en": "Thinking"
  },
  "ConversationChat.thoughtFor": {
    "zh": "思考了 {value1}",
    "en": "Thought for {value1}"
  },
  "ConversationChat.reasoning": {
    "zh": "思考过程",
    "en": "Reasoning"
  },
  "ConversationChat.loadingChatHistory": {
    "zh": "正在读取聊天记录",
    "en": "Loading chat history"
  },
  "ConversationChat.forkBeforeThisMessageCreateAConversationUp": {
    "zh": "从此消息前创建分支（原消息待编辑；无法续接时读取历史）",
    "en": "Branch before this message (edit the original message in the new chat; reads history if the session cannot be resumed)"
  },
  "ConversationChat.forkHereCreateAConversationThroughThisTurn": {
    "zh": "从本轮创建分支",
    "en": "Branch from this turn"
  },
  "ConversationChat.copyMessage": {
    "zh": "复制消息",
    "en": "Copy message"
  },
  "ConversationChat.jumpToOriginalQuote": {
    "zh": "跳到引用的原文",
    "en": "Jump to original quote"
  },
  "ConversationChat.handedOffToWithNoAdditionalInstructions": {
    "zh": "已移交至 {value1}",
    "en": "Handed off to {value1}"
  },
  "ConversationChat.additionalInstructions": {
    "zh": "追加指令",
    "en": "Additional instructions"
  },
  "ConversationChat.messageInsertedDuringTheTurn": {
    "zh": "回合进行中插入的消息",
    "en": "Message inserted during the turn"
  },
  "ConversationChat.expandFullText": {
    "zh": "展开全文",
    "en": "Expand full text"
  },
  "ConversationChat.firstMessageNotSent": {
    "zh": "首条消息未发送：{value1}",
    "en": "First message not sent: {value1}"
  },
  "ConversationChat.contextCompacted": {
    "zh": "上下文已压缩",
    "en": "Context compacted"
  },
  "ConversationChat.stopping": {
    "zh": "正在停止…",
    "en": "Stopping…"
  },
  "ConversationChat.stopAndRetry": {
    "zh": "停止并重试",
    "en": "Stop and retry"
  },
  "ConversationChat.reconnecting": {
    "zh": "正在重连…",
    "en": "Reconnecting…"
  },
  "ConversationChat.reconnectAndRetry": {
    "zh": "重新连接并重试",
    "en": "Reconnect and retry"
  },
  "ConversationChat.workedForS": {
    "zh": "处理了 {value1} 秒",
    "en": "Worked for {value1}s"
  },
  "ConversationChat.copyReply": {
    "zh": "复制回复",
    "en": "Copy reply"
  },
  "ConversationChat.thisReply": {
    "zh": "这条回复",
    "en": "This reply"
  },
  "ConversationChat.quoteInMainConversation": {
    "zh": "引用到主会话",
    "en": "Quote in main conversation"
  },
  "ConversationChat.reasoningEffort": {
    "zh": "推理程度：{value1}",
    "en": "Reasoning effort: {value1}"
  },
  "ConversationChat.steps": {
    "zh": "{steps} 步",
    "en": "{steps} {steps, plural, one {step} other {steps}}"
  },
  "ConversationChat.workDetails": {
    "zh": "工作过程",
    "en": "Work details"
  },
  "ConversationChat.modifiedFiles": {
    "zh": "修改了 {value1} 个文件",
    "en": "Modified {value1} {value1, plural, one {file} other {files}}"
  },
  "ConversationChat.review": {
    "zh": "审查",
    "en": "Review"
  },
  "ConversationChat.viewAllProjectChangesInInspector": {
    "zh": "在检查器里查看项目的全部改动",
    "en": "View all project changes in inspector"
  },
  "ConversationChat.outsideProjectClickToViewThisTurnS": {
    "zh": "{value1}\n项目外文件，点击查看本轮改动",
    "en": "{value1}\nOutside project; click to view this turn's edits"
  },
  "ConversationChat.outsideProject": {
    "zh": "项目外",
    "en": "Outside project"
  },
  "ConversationChat.new": {
    "zh": "新建",
    "en": "New"
  },
  "ConversationChat.collapseFileList": {
    "zh": "收起文件列表",
    "en": "Collapse file list"
  },
  "ConversationChat.showMoreFiles": {
    "zh": "显示另外 {hidden} 个文件",
    "en": "Show {hidden} more files"
  },
  "ConversationChat.handoff": {
    "zh": "（移交）",
    "en": "(Handoff)"
  },
  "ConversationChat.loadEarlierMessages": {
    "zh": "加载更早的聊天记录",
    "en": "Load earlier messages"
  },
  "ConversationChat.loadingEarlierMessages": {
    "zh": "正在加载更早的消息…",
    "en": "Loading earlier messages…"
  },
  "ConversationChat.failedToLoadEarlierMessages": {
    "zh": "未能加载更早的消息。{value1}",
    "en": "Couldn't load earlier messages. {value1}"
  },
  "ConversationChat.jumpToLatest": {
    "zh": "{value1}回到最新",
    "en": "{value1}Jump to latest"
  },
  "ConversationRail.label": {
    "zh": "会话时间线",
    "en": "Chat timeline"
  },
  "ConversationRail.jump": {
    "zh": "跳到：{value1}",
    "en": "Jump to: {value1}"
  },
  "ConversationRail.imageMessage": {
    "zh": "图片消息",
    "en": "Image message"
  },
  "ConversationRail.untitled": {
    "zh": "消息",
    "en": "Message"
  },
  "ConversationRail.noReply": {
    "zh": "尚未回复",
    "en": "No reply yet"
  },
  "ConversationRail.bookmark": {
    "zh": "收藏这条提问",
    "en": "Bookmark this prompt"
  },
  "ConversationRail.unbookmark": {
    "zh": "取消收藏",
    "en": "Remove bookmark"
  },
  "ConversationChat.commentOnThisReply": {
    "zh": "评论这段回复",
    "en": "Comment on this reply"
  },
  "ConversationDraft.newConversation": {
    "zh": "新建会话",
    "en": "New conversation"
  },
  "ConversationDraft.openIn": {
    "zh": "在 {value1} 中打开",
    "en": "Open in {value1}"
  },
  "ConversationDraft.startANewConversation": {
    "zh": "开始新的会话",
    "en": "Start a new conversation"
  },
  "ConversationDraft.chooseAnAgentToStart": {
    "zh": "用哪个开始呢？",
    "en": "Which one to start with?"
  },
  "ConversationDraft.usingTheConfigurationOfWithAFreshConversation": {
    "zh": "沿用「{value1}」的配置，不保留聊天历史。",
    "en": "Using the configuration of “{value1}” with a fresh conversation context."
  },
  "ConversationDraft.newWorktree": {
    "zh": "{value1}新 worktree",
    "en": "{value1}New worktree"
  },
  "ConversationDraft.createABranchAndWorktreeForEachProject": {
    "zh": "主项目从所选分支、其他项目从当前提交创建独立 worktree，不带未提交改动。取消勾选则直接在项目目录修改。",
    "en": "Create a branch and worktree for each project: primary from the selected branch, others from their current commit. Uncommitted changes are excluded. Uncheck to work in the project directories directly"
  },
  "ConversationDraft.createABranchAndWorktreeFromEachProject": {
    "zh": "为各项目从当前提交创建独立 worktree，不带未提交改动。取消勾选则直接在项目目录修改。",
    "en": "Create a branch and worktree from each project's current commit. Uncommitted changes are excluded. Uncheck to work in the project directories directly"
  },
  "ConversationDraft.firstMessage": {
    "zh": "第一条消息",
    "en": "First message"
  },
  "ConversationDraft.chooseAnAgentAboveFirst": {
    "zh": "先选择 Agent",
    "en": "Choose an Agent first"
  },
  "ConversationDraft.scanningAgents": {
    "zh": "正在扫描本机可用的智能体…",
    "en": "Scanning this computer for available agents…"
  },
  "ConversationDraft.agentsScanFailed": {
    "zh": "未能检测本机可用的智能体。",
    "en": "Could not check this computer for available agents."
  },
  "ConversationDraft.noAgentsFound": {
    "zh": "没有检测到可用的外部智能体。",
    "en": "No available external agents were found."
  },
  "ConversationDraft.checkAgentsInSettings": {
    "zh": "去设置检测",
    "en": "Check in Settings"
  },
  "ConversationDraft.creatingWorktreeAndStarting": {
    "zh": "正在建 worktree 并启动 {value1}…",
    "en": "Creating worktree and starting {value1}…"
  },
  "ConversationInspector.loadingChanges": {
    "zh": "正在读取改动…",
    "en": "Loading changes…"
  },
  "ConversationInspector.thisConversationSProjectIsNotInA": {
    "zh": "项目未纳入 Git，无法查看改动。",
    "en": "Project is not in Git; changes unavailable."
  },
  "ConversationInspector.noStartingCommitWasRecordedForThisConversation": {
    "zh": "未记录起始提交",
    "en": "No starting commit recorded"
  },
  "ConversationInspector.commitsInThisConversation": {
    "zh": "本次会话的提交",
    "en": "Commits in this conversation"
  },
  "ConversationInspector.uncommittedChanges": {
    "zh": "未提交的改动",
    "en": "Uncommitted changes"
  },
  "ConversationInspector.noUncommittedChanges": {
    "zh": "没有未提交的改动",
    "en": "No uncommitted changes"
  },
  "ConversationInspector.youShareTheProjectDirectoryUncommittedChangesMay": {
    "zh": "未提交改动可能包含你的修改。",
    "en": "Uncommitted changes may include your own work."
  },
  "ConversationInspector.conversationInspector": {
    "zh": "会话检查器",
    "en": "Conversation inspector"
  },
  "ConversationList.noGrouping": {
    "zh": "不分组",
    "en": "No grouping"
  },
  "ConversationList.agent": {
    "zh": "智能体",
    "en": "Agent"
  },
  "ConversationList.runStatus": {
    "zh": "运行状态",
    "en": "Run status"
  },
  "ConversationList.recentActivity": {
    "zh": "最近活动",
    "en": "Recent activity"
  },
  "ConversationList.created": {
    "zh": "创建时间",
    "en": "Created"
  },
  "ConversationList.title": {
    "zh": "标题",
    "en": "Title"
  },
  "ConversationList.running": {
    "zh": "运行中",
    "en": "Running"
  },
  "ConversationList.groupAwaiting": {
    "zh": "{count} 个等你处理",
    "en": "{count} need your input"
  },
  "ConversationList.groupUnseen": {
    "zh": "{count} 个有新回复",
    "en": "{count} with unread replies"
  },
  "ConversationList.groupFailed": {
    "zh": "{count} 个异常退出",
    "en": "{count} with unexpected exits"
  },
  "ConversationList.groupRunning": {
    "zh": "{count} 个运行中",
    "en": "{count} running"
  },
  "ConversationList.stopped": {
    "zh": "已停止",
    "en": "Stopped"
  },
  "ConversationList.pinned": {
    "zh": "已置顶",
    "en": "Pinned"
  },
  "ConversationList.groupAndSortConversations": {
    "zh": "会话的分组和排序",
    "en": "Group and sort chats"
  },
  "ConversationList.density": {"zh": "列表样式", "en": "Rows"},
  "ConversationList.comfortable": {"zh": "标准", "en": "Comfortable"},
  "ConversationList.compact": {"zh": "紧凑", "en": "Compact"},
  "ConversationList.show": {"zh": "显示", "en": "Show"},
  "ConversationList.kindsAll": {"zh": "全部", "en": "All"},
  "ConversationList.kindsConversations": {"zh": "仅会话", "en": "Conversations only"},
  "ConversationList.kindsDiscussions": {"zh": "仅讨论", "en": "Discussions only"},
  "ConversationList.kindsTasks": {"zh": "仅任务", "en": "Tasks only"},
  "ConversationList.noStartedTasksYet": {"zh": "暂无任务会话", "en": "No task conversations"},
  "ConversationList.showAllKinds": {"zh": "显示全部", "en": "Show all"},
  "ConversationList.noGroupChatsYet": {"zh": "暂无讨论", "en": "No discussions"},
  "ConversationPeek.details": {"zh": "会话详情", "en": "Conversation details"},
  "DiscussionPeek.details": {"zh": "讨论详情", "en": "Discussion details"},
  "DiscussionPeek.chair": {"zh": "主持", "en": "Chair"},
  "ConversationPeek.agent": {"zh": "智能体", "en": "Agent"},
  "ConversationPeek.status": {"zh": "状态", "en": "Status"},
  "ConversationPeek.context": {"zh": "上下文", "en": "Context usage"},
  "ConversationPeek.projects": {"zh": "项目", "en": "Projects"},
  "ConversationPeek.noProject": {"zh": "未选项目", "en": "No project"},
  "ConversationPeek.workspace": {"zh": "工作目录", "en": "Works in"},
  "ConversationPeek.branch": {"zh": "分支", "en": "Branch"},
  "ConversationPeek.detached": {"zh": "未在分支上", "en": "Detached HEAD"},
  "ConversationPeek.changes": {"zh": "{count} 处未提交改动", "en": "{count} uncommitted {count, plural, one {change} other {changes}}"},
  "ConversationPeek.time": {"zh": "时间", "en": "Time"},
  "ConversationPeek.createdUpdated": {"zh": "{created} 创建 · {updated}活动", "en": "Created {created} · active {updated}"},
  "ConversationList.groupBy": {
    "zh": "分组方式",
    "en": "Group by"
  },
  "ConversationList.sortBy": {
    "zh": "排序方式",
    "en": "Sort by"
  },
  "ConversationList.showArchived": {
    "zh": "显示已归档（{archived}）",
    "en": "Show archived ({archived})"
  },
  "ConversationList.conversationTitle": {
    "zh": "会话标题",
    "en": "Conversation title"
  },
  "ConversationList.inPane": {
    "zh": "在第 {value1} 列",
    "en": "In pane {value1}"
  },
  "ConversationList.conversations": {
    "zh": "会话列表",
    "en": "Chats"
  },
  "ConversationList.searchConversations": {
    "zh": "搜索会话",
    "en": "Search chats"
  },
  "ConversationList.groupAndSort": {
    "zh": "分组和排序",
    "en": "Group and sort"
  },
  "ConversationList.newConversation": {
    "zh": "新建会话",
    "en": "New chat"
  },
  "ConversationList.titleProjectNameOrChatContent": {
    "zh": "标题、项目名或聊天内容",
    "en": "Title, project name, or chat content"
  },
  "ConversationList.noConversationsYetClickAtTheTopRight": {
    "zh": "暂无会话",
    "en": "No conversations"
  },
  "ConversationList.noConversationsMatch": {
    "zh": "未找到会话",
    "en": "No matching conversations"
  },
  "ConversationList.newConversationIn": {
    "zh": "在 {value1} 新建会话",
    "en": "New chat in {value1}"
  },
  "ConversationList.archived": {
    "zh": "已归档",
    "en": "Archived"
  },
  "ConversationList.archived_718": {
    "zh": "{value1}已归档{value2}",
    "en": "{value1}Archived{value2}"
  },
  "ConversationList.showMore": {
    "zh": "显示更多（{hidden}）",
    "en": "Show {hidden} more"
  },
  "ConversationList.showLess": {
    "zh": "收起",
    "en": "Show less"
  },
  "ConversationSplit.rightPane": {
    "zh": "右列",
    "en": "Right pane"
  },
  "ConversationStatus.newActivity": {
    "zh": "有新动态",
    "en": "New activity"
  },
  "ConversationView.forkedFrom": {
    "zh": "分支来源：{value1}",
    "en": "Branch source: {value1}"
  },
  "ConversationView.forkedFromADeletedConversation": {
    "zh": "fork 自一条已删除的会话",
    "en": "Forked from a deleted conversation"
  },
  "ConversationView.inspectorToDos": {
    "zh": "检查器 · {todoLeft} 项待办",
    "en": "Inspector · {todoLeft} to-dos"
  },
  "ConversationView.viewChanges": {
    "zh": "查看改动",
    "en": "View changes"
  },
  "ConversationView.viewPlan": {
    "zh": "查看计划",
    "en": "View plan"
  },
  "ConversationView.viewRawData": {
    "zh": "查看原始数据",
    "en": "View raw data"
  },
  "ConversationView.pane": {
    "zh": "第 {value1} 列：{value2}",
    "en": "Pane {value1}: {value2}"
  },
  "ConversationView.conversation": {
    "zh": "{value1} 的会话",
    "en": "{value1} conversation"
  },
  "ConversationView.active": {
    "zh": "，当前",
    "en": ", active"
  },
  "ConversationView.clickToRename": {
    "zh": "{value1}\n点击重命名",
    "en": "{value1}\nClick to rename"
  },
  "ConversationView.investigate": {
    "zh": "分析 {value1}{value2}",
    "en": "Analyze {value1}{value2}"
  },
  "ConversationView.fromRoutine": {
    "zh": "来自定时任务：{value1}",
    "en": "From routine: {value1}"
  },
  "ConversationView.backToGroupChat": {
    "zh": "回到讨论",
    "en": "Back to discussion"
  },
  "ConversationView.startABlankConversationWithTheCurrentConfiguration": {
    "zh": "沿用当前配置，开启空白会话",
    "en": "Start a blank conversation with the current configuration"
  },
  "ConversationView.inspectorToDos_739": {
    "zh": "检查器，{todoLeft} 项待办",
    "en": "Inspector, {todoLeft} to-dos"
  },
  "ConversationView.inspector": {
    "zh": "检查器",
    "en": "Inspector"
  },
  "ConversationView.collapseInspector": {
    "zh": "收起检查器",
    "en": "Collapse inspector"
  },
  "ConversationView.helperNeedsYourResponse": {
    "zh": "小助手等你处理",
    "en": "Helper needs your response"
  },
  "ConversationView.closeThisPane": {
    "zh": "关闭这一列",
    "en": "Close this pane"
  },
  "ConversationView.releaseToOpenInARightSplitPane": {
    "zh": "松开，在右侧分屏打开",
    "en": "Release to open in a right split pane"
  },
  "CopyButton.copy": {
    "zh": "复制",
    "en": "Copy"
  },
  "DashboardPanel.loading": {
    "zh": "正在读取…",
    "en": "Loading…"
  },
  "DependencyPicker.waitingForTasks": {
    "zh": "{value1}，等待 {waiting} 个任务",
    "en": "{value1}, waiting for {waiting} {waiting, plural, one {task} other {tasks}}"
  },
  "DependencyPicker.clickToOpen": {
    "zh": "{status} · 点击打开",
    "en": "{status} · Click to open"
  },
  "DependencyPicker.removeDependency": {
    "zh": "移除依赖 {value1}",
    "en": "Remove dependency {value1}"
  },
  "DependencyPicker.addDependency": {
    "zh": "添加依赖",
    "en": "Add dependency"
  },
  "DependencyPicker.searchTasks": {
    "zh": "搜索任务",
    "en": "Search tasks"
  },
  "DependencyPicker.noMatchingTasks": {
    "zh": "没有匹配的任务",
    "en": "No matching tasks"
  },
  "DependencyPicker.noOtherTasksAvailableAsDependencies": {
    "zh": "没有其他可以依赖的任务",
    "en": "No other tasks available as dependencies"
  },
  "DependencyPicker.excludedTasksThatWouldCreateADependencyCycle": {
    "zh": "已排除 {looped} 个会形成循环依赖的任务",
    "en": "Excluded {looped} {looped, plural, one {task} other {tasks}} that would create a dependency cycle"
  },
  "DependencyPicker.addDependency_789": {
    "zh": "＋ 添加依赖",
    "en": "＋ Add dependency"
  },
  "DiffComments.commentOnLine": {
    "zh": "评论第 {line} 行",
    "en": "Comment on line {line}"
  },
  "DiffComments.commentOnThisLineShiftClickAnotherLine": {
    "zh": "评论这一行，按住 Shift 再点一行可以选一段",
    "en": "Comment on this line; Shift-click another line to select a range"
  },
  "DiffComments.quoteOnlyThisCode": {
    "zh": "只引用这段代码",
    "en": "Quote only this code"
  },
  "DiffComments.removeComment": {
    "zh": "移除这条评论",
    "en": "Remove comment"
  },
  "DiffComments.commentOnLine_794": {
    "zh": "对第 {line} 行说点什么",
    "en": "Comment on line {line}"
  },
  "DiffComments.commentOnTheseLines": {
    "zh": "对这几行说点什么",
    "en": "Comment on these lines"
  },
  "DiffComments.comments": {
    "zh": "评论",
    "en": "Comments"
  },
  "DiffComments.commentsInTheComposerWillBeSentWith": {
    "zh": "{value1} 条评论将随下一条消息发送。",
    "en": "{value1} {value1, plural, one {comment} other {comments}} in the composer will be sent with your next message."
  },
  "discussionFormats.auto": {"zh": "自动", "en": "Auto"},
  "discussionFormats.reasonDraft": {"zh": "需要起草文稿", "en": "it looks like a document to write"},
  "discussionFormats.reasonResearch": {"zh": "适合分头调研", "en": "it looks like something to find out, in parts"},
  "discussionFormats.reasonDiscuss": {"zh": "需要比较观点并得出结论", "en": "it looks like views to weigh and a conclusion to reach"},
  "discussionRequirements.debate": {"zh": "正反辩论", "en": "Debate"},
  "discussionRequirements.debateDescription": {"zh": "成员分正反方、立场不变，3 人以上时最后一位做裁判兼主持", "en": "Members argue fixed sides; with three or more, the last judges and chairs"},
  "discussionRequirements.relay": {"zh": "接力补充", "en": "Relay"},
  "discussionRequirements.relayDescription": {"zh": "从第 2 轮起每人在别人的基础上补充，不重复", "en": "From round 2 each adds to what the others wrote"},
  "discussionFormats.label": {"zh": "讨论方式", "en": "Format"},
  "discussionFormats.roundtable": {"zh": "圆桌讨论", "en": "Round table"},
  "discussionFormats.roundtableDescription": {"zh": "梳理共识与分歧", "en": "Sort out agreement and disagreement"},
  "discussionFormats.roundtableFlow": {"zh": "独立发言 → 互评 → 总结", "en": "Answer alone → respond to each other → chair sums up"},
  "discussionFormats.review": {"zh": "起草评审", "en": "Draft and review"},
  "discussionFormats.reviewDescription": {"zh": "起草并评审文稿", "en": "Draft a document and have it reviewed"},
  "discussionFormats.reviewFlow": {"zh": "起草 → 独立评审 → 修订至全员通过", "en": "The chair drafts → the others review alone → revise until all pass"},
  "DiscussionDraft.revisions": {"zh": "{value1} 次", "en": "{value1} {value1, plural, one {revision} other {revisions}}"},
  "DiscussionDraft.startReview": {"zh": "开始起草评审", "en": "Start drafting"},
  "DiscussionDraft.whatShouldBeDrafted": {"zh": "输入起草内容和要求…", "en": "What should be drafted? Describe it and what it needs, e.g. the reminder settings page: advance reminders, quiet hours and repeats for overdue items."},
  "discussions.reviewDone": {"zh": "已定稿", "en": "Finalized"},
  "discussions.reviewFinishing": {"zh": "整理定稿", "en": "Finalizing"},
  "discussions.reviewDrafting": {"zh": "起草中", "en": "Drafting"},
  "discussions.reviewReviewing": {"zh": "第 {version} 版评审中", "en": "Reviewing draft {version}"},
  "discussions.reviewRevising": {"zh": "修订第 {version} 版", "en": "Revising to draft {version}"},
  "DiscussionView.reviseAgain": {"zh": "再改一版", "en": "Revise again"},
  "DiscussionView.reviseAgainHint": {"zh": "按最新意见修订并重新评审。", "en": "The author revises once more on the latest reviews and what you added, then it is reviewed again"},
  "DiscussionView.finishWithWhatIsThere": {"zh": "结束并整理已有结果", "en": "Finish with what's there"},
  "DiscussionView.finishWithWhatIsThereHint": {"zh": "按最新版定稿，保留未通过标记。", "en": "Take the latest draft as final now; it is marked if not every reviewer passed it"},
  "DiscussionView.stageDraft": {"zh": "第 {version} 版 · 起草", "en": "Draft {version}"},
  "DiscussionView.stageReview": {"zh": "第 {version} 版 · 评审", "en": "Review of draft {version}"},
  "DiscussionView.stageRevise": {"zh": "第 {version} 版 · 修订", "en": "Draft {version} · revision"},
  "DiscussionView.stageFinal": {"zh": "定稿 · 第 {version} 版", "en": "Final · draft {version}"},
  "DiscussionView.stageFinalTodo": {"zh": "定稿", "en": "Final"},
  "DiscussionView.aReviewKeepsItsMembers": {"zh": "起草评审的成员在开始后不能增减", "en": "A review keeps the members it began with"},
  "DiscussionView.verdictPass": {"zh": "通过", "en": "Passed"},
  "DiscussionView.verdictChange": {"zh": "需修改", "en": "Changes requested"},
  "DiscussionView.allReviewersPassed": {"zh": "评审通过 {count}/{count}", "en": "Passed by all {count} reviewers"},
  "DiscussionView.notPassed": {"zh": "未全部通过评审", "en": "Not passed by every reviewer"},
  "DiscussionView.revisedTimes": {"zh": "修订 {count} 次", "en": "Revised {count} {count, plural, one {time} other {times}}"},
  "DiscussionView.discussThisDraft": {"zh": "继续讨论", "en": "Continue discussion"},
  "DiscussionView.discussThisDraftTopic": {"zh": "围绕下面这份稿子讨论：它有什么问题、怎么落地。\n\n{text}", "en": "Discuss the draft below: what is wrong with it, and how to carry it out.\n\n{text}"},
  "DiscussionView.createTaskFromDraft": {"zh": "新建任务", "en": "New task"},
  "DiscussionView.reviewProgress": {"zh": "评审进度", "en": "Review progress"},
  "DiscussionView.passedCount": {"zh": "通过 {passed}/{total}", "en": "{passed}/{total} passed"},
  "DiscussionView.changeCount": {"zh": "需修改 {count}/{total}", "en": "{count}/{total} want changes"},
  "DiscussionView.passedSoFar": {"zh": "{passed}/{total}", "en": "{passed}/{total}"},
  "DiscussionView.allPassedFinal": {"zh": "第 {version} 版定稿（全员通过）", "en": "Every reviewer passed it: draft {version} is final"},
  "DiscussionView.finalWithoutPass": {"zh": "第 {version} 版定稿（未全通过）", "en": "Draft {version} is final without every reviewer passing it"},
  "DiscussionView.author": {"zh": "作者", "en": "Author"},
  "DiscussionView.reviewer": {"zh": "评审", "en": "Reviewer"},
  "DiscussionView.reviewComposerRunning": {"zh": "补充意见…", "en": "Add feedback…"},
  "DiscussionView.reviewComposerStopped": {"zh": "补充意见后重新评审，或 @成员追问。", "en": "Add notes and the author revises again for review; @ a member to ask them alone"},
  "DiscussionView.namesWaitForTheReview": {"zh": "评审中，暂不能 @成员", "en": "You can’t @ members during review"},
  "discussionFormats.research": {"zh": "分工调研", "en": "Split research"},
  "discussionFormats.researchDescription": {"zh": "分头查证并汇总", "en": "Look into parts separately, then report"},
  "discussionFormats.researchFlow": {"zh": "拆题 → 分头调研 → 汇总", "en": "The chair splits the question → the others each look into a part → the chair reports"},
  "DiscussionDraft.startResearch": {"zh": "开始分工调研", "en": "Start research"},
  "DiscussionDraft.whatShouldBeResearched": {"zh": "输入调研问题和范围…", "en": "What should be looked into? Describe the question and its scope, e.g. why the site build got slow: dependencies, bundler config and image processing."},
  "discussions.researchDone": {"zh": "已出报告", "en": "Reported"},
  "discussions.researchSplitting": {"zh": "拆题中", "en": "Splitting"},
  "discussions.researchResearching": {"zh": "调研中", "en": "Researching"},
  "discussions.researchReporting": {"zh": "汇总中", "en": "Reporting"},
  "DiscussionView.reportNow": {"zh": "现在汇总", "en": "Report now"},
  "DiscussionView.reportNowHint": {"zh": "用已有调研结果汇总报告。", "en": "Don't wait for the members still looking; the chair reports on what is in"},
  "DiscussionView.researchSplit": {"zh": "拆题", "en": "Split"},
  "DiscussionView.researchResearch": {"zh": "各自调研", "en": "Research"},
  "DiscussionView.researchReport": {"zh": "汇总报告", "en": "Report"},
  "DiscussionView.researchProgress": {"zh": "调研进度", "en": "Research progress"},
  "DiscussionView.researchReportTitle": {"zh": "调研报告", "en": "Research report"},
  "DiscussionView.discussThisReport": {"zh": "继续讨论", "en": "Continue discussion"},
  "DiscussionView.discussThisReportTopic": {"zh": "围绕下面这份调研报告讨论：该怎么做、先做什么。\n\n{text}", "en": "Discuss the research report below: what to do, and what first.\n\n{text}"},
  "DiscussionView.researcher": {"zh": "调研", "en": "Researcher"},
  "DiscussionView.researchComposerRunning": {"zh": "补充内容…", "en": "Add notes…"},
  "DiscussionView.researchComposerStopped": {"zh": "@ 成员可单独追问他查到的内容", "en": "@ a member to ask about what they found"},
  "DiscussionView.draftFromThis": {"zh": "起草文稿", "en": "Draft document"},
  "DiscussionView.draftFromThisTopic": {"zh": "根据下面的讨论结论起草一份文稿，把结论落成可以直接用的内容。\n\n{text}", "en": "Draft a document from the conclusions below, turning them into something ready to use.\n\n{text}"},
  "DiscussionView.awaitingBelow": {"zh": "等待确认", "en": "Awaiting approval"},
  "AgentRequests.membersLabel": {"zh": "成员等你处理的请求", "en": "Members' requests waiting on you"},
  "AgentRequests.delegationsLabel": {"zh": "委派等你处理的请求", "en": "Delegated agents' requests waiting on you"},
  "AgentRequests.waits": {"zh": "{name} 在等你", "en": "{name} is waiting on you"},
  "AgentRequests.openConversation": {"zh": "打开它的会话", "en": "Open its conversation"},
  "AgentCallResume.resume": {"zh": "继续", "en": "Resume"},
  "AgentCallResume.title": {"zh": "继续委派「{name}」", "en": "Resume the delegation to {name}"},
  "AgentCallResume.hint": {"zh": "在原子会话继续，保留进度。结果自动返回主会话并标记为续跑。", "en": "It goes on in its own conversation, keeping its progress; the result comes back to this conversation like a new delegation's, marked as resumed."},
  "AgentCallResume.turnsSince": {"zh": "中断后主会话又进行了 {count} 轮，代码可能已变更。", "en": "This conversation has taken {count} {count, plural, one {turn} other {turns}} since the delegation stopped; the code may have changed."},
  "AgentCallResume.redone": {"zh": "同一任务已重新委派并完成。", "en": "The same task was delegated again later, and finished."},
  "AgentCallResume.note": {"zh": "补充说明（可选）", "en": "A note for it (optional)"},
  "AgentCallResume.notePlaceholder": {"zh": "如：接口已改名为 reminderLead；只做后端", "en": "e.g. the setting is now called reminderLead; only the backend part"},
  "AgentCallResume.again": {"zh": "改为重新委派", "en": "Delegate it again instead"},
  "AgentCallResume.attempt": {"zh": "第 {count} 次", "en": "Attempt {count}"},
  "AgentCallResume.blockedOpen": {"zh": "这项委派还在进行。", "en": "This delegation is still going."},
  "AgentCallResume.blockedCompleted": {"zh": "这项委派已经完成；要追问请重新委派。", "en": "This delegation finished; to ask more, delegate again."},
  "AgentCallResume.blockedNotStarted": {"zh": "原委派未启动，请重新委派。", "en": "This delegation never started, so there is nothing to go on from; delegate it again."},
  "AgentCallResume.blockedLimit": {"zh": "已续跑 3 次，请重新委派。", "en": "This delegation has been resumed 3 times; delegate it again."},
  "AgentCallResume.blockedReadOnly": {"zh": "主会话只读，不能继续修改文件。", "en": "This conversation is read-only now, so a delegation that edits can't go on."},
  "AgentCallResume.blockedParentGone": {"zh": "主会话已归档。", "en": "This conversation is archived."},
  "AgentCallResume.blockedQuota": {"zh": "额度已用完，恢复后可继续。", "en": "This agent's quota is used up; resume once it resets."},
  "AgentCallResume.blockedGone": {"zh": "这项委派的子会话已不在，请重新委派。", "en": "This delegation's conversation is gone; delegate it again."},
  "DraftModeSwitch.label": {"zh": "新建", "en": "Start"},
  "DraftModeSwitch.single": {"zh": "单聊", "en": "Single chat"},
  "DraftModeSwitch.group": {"zh": "讨论", "en": "Discussion"},
  "DraftModeSwitch.profileBlocks": {"zh": "讨论不支持直接使用已配置的智能体，移除后可切换。", "en": "Discussion members can't use an agent profile; remove it above to switch"},
  "DiscussionDraft.settingsSummary": {"zh": "讨论设置：最多 {rounds} 轮{anonymous}{requirements}", "en": "Settings: up to {rounds} rounds{anonymous}{requirements}"},
  "DiscussionDraft.membersReadOnly": {"zh": "只读", "en": "Read only"},
  "DiscussionDraft.membersReadOnlyHint": {"zh": "可读项目代码，不改文件、不执行计划。", "en": "Members can read the projects' code but not edit files or run plans"},
  "DiscussionDraft.newGroupChat": {
    "zh": "新建讨论",
    "en": "New discussion"
  },
  "DiscussionDraft.topic": {
    "zh": "主题",
    "en": "Topic"
  },
  "DiscussionDraft.whatShouldBeDiscussedDescribeTheQuestionAnd": {
    "zh": "输入议题…",
    "en": "What should be discussed? Describe the question and context, e.g. should this repository's chat-host be split into two layers? What are the tradeoffs?"
  },
  "DiscussionRosters.squadUnavailable": {"zh": "检查团队成员、主持人及智能体配置。", "en": "Check the team members, lead and agent configuration."},
  "DiscussionRosters.saveFailed": {"zh": "保存失败。", "en": "Could not save the member group."},
  "DiscussionRosters.invalidAgent": {"zh": "「{name}」的智能体不可用，请重选。", "en": "The runner for member “{name}” is unavailable. Choose it again."},
  "DiscussionRosters.invalidProvider": {"zh": "「{name}」的服务商不可用，请重选。", "en": "The provider for member “{name}” is unavailable. Choose it again."},
  "DiscussionRosters.invalidModel": {"zh": "「{name}」的模型不可用，请重选。", "en": "The model for member “{name}” is unavailable. Choose it again."},
  "DiscussionRosters.invalidEffort": {"zh": "「{name}」的推理强度不可用，请重选。", "en": "The reasoning effort for member “{name}” is unavailable. Choose it again."},
  "DiscussionRosters.catalogUnavailable": {"zh": "无法读取「{name}」的模型，请重试。", "en": "Could not check the models for member “{name}”. Try again."},
  "DiscussionDraft.members": {
    "zh": "成员",
    "en": "Members"
  },
  "DiscussionDraft.nameForMentions": {
    "zh": "名称（@ 提及）",
    "en": "Name (for @mentions)"
  },
  "DiscussionDraft.positionOrPerspective": {
    "zh": "立场或角度",
    "en": "Position or perspective"
  },
  "DiscussionDraft.maximumRounds": {
    "zh": "最多几轮",
    "en": "Maximum rounds"
  },
  "DiscussionDraft.rounds": {
    "zh": "{rounds} 轮",
    "en": "{rounds} {rounds, plural, one {round} other {rounds}}"
  },
  "DiscussionDraft.rounds_823": {
    "zh": "{value1} 轮",
    "en": "{value1} {value1, plural, one {round} other {rounds}}"
  },
  "DiscussionDraft.anonymousPeerReview": {
    "zh": "{value1}匿名互评",
    "en": "{value1}Anonymous peer review"
  },
  "DiscussionDraft.starting": {
    "zh": "正在启动…",
    "en": "Starting…"
  },
  "DiscussionDraft.startDiscussion": {
    "zh": "开始讨论",
    "en": "Start discussion"
  },
  "DiscussionMemberForm.addAMember": {
    "zh": "添加成员",
    "en": "Add member"
  },
  "DiscussionMemberForm.theySeeAllEarlierPostsAndJoinFrom": {
    "zh": "可查看全部历史发言，从下一轮参与。",
    "en": "Can see all earlier posts and joins next round."
  },
  "DiscussionMemberForm.optionalEGCritic": {
    "zh": "选填，如：审查问题",
    "en": "Optional, e.g. critic"
  },
  "DiscussionMemberForm.aMemberNamedAlreadyExistsChooseAnotherName": {
    "zh": "「{value1}」重名，请修改名称。",
    "en": "A member named “{value1}” already exists. Choose another name for @mentions."
  },
  "DiscussionMemberForm.join": {
    "zh": "加入",
    "en": "Join"
  },
  "DiscussionMemberForm.addAMemberToSpeakFromTheNext": {
    "zh": "新成员从下一轮发言",
    "en": "Add a member to speak from the next round"
  },
  "DiscussionMentions.askEveryMemberToAnswerNow": {
    "zh": "全员立即回答",
    "en": "Everyone answers now"
  },
  "DiscussionMentions.stillSpeaking": {
    "zh": "还在发言",
    "en": "Still speaking"
  },
  "DiscussionMentions.askOnlyThem": {
    "zh": "{value1}",
    "en": "{value1}"
  },
  "DiscussionMentions.mentionMember": {
    "zh": "提到成员",
    "en": "Mention member"
  },
  "DiscussionMentions.navigateSelectClose": {
    "zh": "{value1} 选择 {value2} 选用 {value3} 关闭",
    "en": "{value1} Navigate {value2} Select {value3} Close"
  },
  "DiscussionRequirements.discussionRequirementsOptional": {
    "zh": "讨论要求（可选）",
    "en": "Discussion requirements (optional)"
  },
  "DiscussionRequirements.usePreset": {
    "zh": "预设",
    "en": "Use preset"
  },
  "DiscussionRequirements.custom": {
    "zh": "自定义",
    "en": "Custom"
  },
  "DiscussionRequirements.choosingAPresetReplacesTheContentBelowYou": {
    "zh": "选择预设会替换下方内容，仍可继续编辑",
    "en": "Choosing a preset replaces the content below; you can still edit it"
  },
  "DiscussionRequirements.sharedRequirementsForLengthStyleReasoningOrOutput": {
    "zh": "篇幅、表达、论证和输出要求",
    "en": "Shared requirements for length, style, reasoning, or output format"
  },
  "DiscussionRequirements.appliesToEveryMemberEveryRoundAndThe": {
    "zh": "适用于全员发言及总结；清空后不加额外要求。",
    "en": "Applies to every member’s posts and summary. Clear to add no extra requirements."
  },
  "DiscussionView.pause": {
    "zh": "暂停",
    "en": "Pause"
  },
  "DiscussionView.pauseAfterThisRoundFinishes": {
    "zh": "这一轮说完后先停下",
    "en": "Pause after this round finishes"
  },
  "DiscussionView.continue": {
    "zh": "继续",
    "en": "Continue"
  },
  "DiscussionView.resumeTheDiscussionFromWhereItStopped": {
    "zh": "从停下的地方接着讨论",
    "en": "Resume the discussion from where it stopped"
  },
  "DiscussionView.anotherRound": {
    "zh": "再来一轮",
    "en": "Another round"
  },
  "DiscussionView.reviewEachOtherSViewsAgainThenSummarize": {
    "zh": "再次互评并总结",
    "en": "Review each other's views again, then summarize"
  },
  "DiscussionView.summarizeNow": {
    "zh": "立即总结",
    "en": "Summarize now"
  },
  "DiscussionView.askTheChairToSummarizeAfterThisRound": {
    "zh": "本轮后总结",
    "en": "Ask the chair to summarize after this round"
  },
  "DiscussionView.stop": {
    "zh": "停止",
    "en": "Stop"
  },
  "DiscussionView.interruptCurrentSpeakersAndPause": {
    "zh": "打断正在发言的成员并暂停",
    "en": "Interrupt current speakers and pause"
  },
  "DiscussionView.continueDiscussion": {
    "zh": "接着聊",
    "en": "Continue discussion"
  },
  "DiscussionView.addThoughtsOrQuestionsToTheCurrentTopic": {
    "zh": "补充或追问，发送后开始下一轮。",
    "en": "Add thoughts or questions to the current topic, then discuss for another round"
  },
  "DiscussionView.newTopic": {
    "zh": "新议题",
    "en": "New topic"
  },
  "DiscussionView.startANewTopicWithIndependentAnswersDiscussion": {
    "zh": "新议题重新讨论，成员和项目不变。",
    "en": "Start a new topic with independent answers, discussion, and summary, keeping members and projects"
  },
  "DiscussionView.independentAnswer": {
    "zh": "独立作答",
    "en": "Independent answer"
  },
  "DiscussionView.response": {
    "zh": "回应",
    "en": "Response"
  },
  "DiscussionView.answerToYou": {
    "zh": "回答你",
    "en": "Answer to you"
  },
  "DiscussionView.summary": {
    "zh": "总结",
    "en": "Summary"
  },
  "DiscussionView.conclusionsFromGroupChat": {
    "zh": "来自讨论「{value1}」的结论。",
    "en": "Conclusions from discussion “{value1}”."
  },
  "DiscussionView.discussionTopic": {
    "zh": "## 讨论主题",
    "en": "## Discussion topic"
  },
  "DiscussionView.sAnswerToYouInGroupChat": {
    "zh": "讨论「{value1}」中 {name} 的回答。",
    "en": "{name}'s answer to you in discussion “{value1}”."
  },
  "DiscussionView.yourQuestion": {
    "zh": "## 你的问题",
    "en": "## Your question"
  },
  "DiscussionView.sAnswer": {
    "zh": "## {name} 的回答",
    "en": "## {name}'s answer"
  },
  "DiscussionView.atLeast2MembersMustRemain": {
    "zh": "至少要留 2 位成员",
    "en": "At least 2 members must remain"
  },
  "DiscussionView.theChairMustStayToWriteTheSummary": {
    "zh": "主持人要写总结，不能离开",
    "en": "The chair must stay to write the summary"
  },
  "DiscussionView.theyAreStillSpeakingWaitUntilTheyFinish": {
    "zh": "它还在发言，等它说完",
    "en": "They are still speaking; wait until they finish"
  },
  "DiscussionView.removeFromTheDiscussionTheirPostsWillBe": {
    "zh": "移除「{value1}」？保留历史发言。",
    "en": "Remove “{value1}” from the discussion? Their posts will be kept."
  },
  "DiscussionView.clickToViewToolCallsAndApprovalRequests": {
    "zh": "{value1}查看工具调用和审批请求",
    "en": "{value1}Click to view tool calls and approval requests"
  },
  "DiscussionView.position": {
    "zh": "立场：{value1}\n",
    "en": "Position: {value1}\n"
  },
  "DiscussionView.chair": {
    "zh": "主持",
    "en": "Chair"
  },
  "DiscussionView.memberActions": {"zh": "{name} 的操作", "en": "Actions for {name}"},
  "DiscussionView.mentionMember": {"zh": "提及", "en": "Mention"},
  "DiscussionView.removeMemberShort": {"zh": "移除", "en": "Remove"},
  "DiscussionView.removedMember": {
    "zh": "已移除的成员",
    "en": "Removed member"
  },
  "DiscussionView.left": {
    "zh": "已离开",
    "en": "Left"
  },
  "DiscussionView.couldNotPostThisTime": {
    "zh": "发言失败：{value1}",
    "en": "Could not post this time: {value1}"
  },
  "DiscussionView.unknownReason": {
    "zh": "未知原因",
    "en": "Unknown reason"
  },
  "DiscussionView.thinking": {
    "zh": "{value1}{value2}{value3}正在思考",
    "en": "{value1}{value2}{value3}Thinking"
  },
  "DiscussionView.me": {
    "zh": "我",
    "en": "Me"
  },
  "DiscussionView.discussionSummary": {
    "zh": "讨论总结",
    "en": "Discussion summary"
  },
  "DiscussionView.createTaskFromConclusions": {
    "zh": "新建任务",
    "en": "New task"
  },
  "DiscussionView.createTaskFromAnswer": {
    "zh": "新建任务",
    "en": "New task"
  },
  "DiscussionView.copyPost": {
    "zh": "复制发言",
    "en": "Copy post"
  },
  "DiscussionView.independentAnswersHiddenFromEachOther": {
    "zh": "独立发言",
    "en": "Independent answers, hidden from each other"
  },
  "DiscussionView.mutualResponses": {
    "zh": "互评",
    "en": "Mutual responses"
  },
  "DiscussionView.opening": {
    "zh": "开场",
    "en": "Opening"
  },
  "DiscussionView.round": {
    "zh": "第 {shown} 轮",
    "en": "Round {shown}"
  },
  "DiscussionView.round_897": {
    "zh": "第 {shown} 轮{value2}{value3}",
    "en": "Round {shown}{value2}{value3}"
  },
  "DiscussionView.viewSequentially": {
    "zh": "列表",
    "en": "View sequentially"
  },
  "DiscussionView.compareSideBySide": {
    "zh": "并排",
    "en": "Compare side by side"
  },
  "DiscussionView.groupChat": {
    "zh": "讨论「{value1}」",
    "en": "Discussion “{value1}”"
  },
  "DiscussionView.groupChatTitle": {
    "zh": "讨论标题",
    "en": "Discussion title"
  },
  "DiscussionView.anonymousPeerReview": {
    "zh": "匿名互评",
    "en": "Anonymous peer review"
  },
  "DiscussionView.loadingPosts": {
    "zh": "{value1} 正在读取发言…",
    "en": "{value1} Loading posts…"
  },
  "DiscussionView.groupChat_910": {
    "zh": "讨论",
    "en": "Discussion"
  },
  "DiscussionView.posts": {
    "zh": "发言",
    "en": "Posts"
  },
  "DiscussionView.writeANewTopicIndependentAnswersUpTo": {
    "zh": "输入新议题（最多 {value1} 轮）…",
    "en": "New topic (up to {value1} rounds)…"
  },
  "DiscussionView.addThoughtsOrQuestionsForAnotherRoundMember": {
    "zh": "继续讨论…",
    "en": "Continue the discussion…"
  },
  "DiscussionView.addANoteForEveryoneToSeeNext": {
    "zh": "补充内容…",
    "en": "Add a note…"
  },
  "DiscussionView.sentMessages": {
    "zh": "发出的消息",
    "en": "Sent messages"
  },
  "DiscussionView.membersAreStillSpeakingPauseOrWaitUntil": {
    "zh": "请暂停或结束当前讨论后再换议题。",
    "en": "Members are still speaking. Pause or wait until the discussion ends before changing topics"
  },
  "DiscussionView.membersAreStillSpeakingPauseOrWaitUntil_917": {
    "zh": "请暂停或等待讨论结束。",
    "en": "Members are still speaking. Pause or wait until the discussion ends"
  },
  "DiscussionView.isStillSpeakingWaitBeforeAskingAgain": {
    "zh": "{value1} 还在发言，请稍候。",
    "en": "{value1} is still speaking. Wait before asking again"
  },
  "DraftBranchPicker.branchTheNewWorktreeFromHere": {
    "zh": "新 worktree 从这个分支拉出",
    "en": "Branch the new worktree from here"
  },
  "DraftBranchPicker.workOnThisBranchChoosingAnotherSwitchesThe": {
    "zh": "在这个分支上工作；选别的分支，发送时会把项目目录切过去",
    "en": "Work on this branch. Choosing another switches the project directory when you send"
  },
  "DraftBranchPicker.from": {
    "zh": "从",
    "en": "From"
  },
  "DraftBranchPicker.chooseStartingBranch": {
    "zh": "选择起点分支",
    "en": "Choose starting branch"
  },
  "DraftBranchPicker.chooseBranch": {
    "zh": "选择分支",
    "en": "Choose branch"
  },
  "DraftBranchPicker.startingBranchForSNewWorktree": {
    "zh": "{value1} 的新 worktree 从哪个分支拉出",
    "en": "Starting branch for {value1}'s new worktree"
  },
  "DraftBranchPicker.branchToWorkOnIn": {
    "zh": "在 {value1} 的哪个分支上工作",
    "en": "Branch to work on in {value1}"
  },
  "DraftBranchPicker.current": {
    "zh": "当前",
    "en": "Current"
  },
  "DraftBranchPicker.hasUncommittedChangesAndCannotSwitchCommitOr": {
    "zh": "{project} 有 {value2} 个未提交的改动，切不过去：先提交或暂存，或勾选新 worktree",
    "en": "{project} has {value2} uncommitted changes and cannot switch. Commit or stash them, or choose a new worktree"
  },
  "DraftBranchPicker.conversationsAlsoUseThisDirectory": {
    "zh": "；会话{value1}也在用这个目录",
    "en": "; conversations {value1} also use this directory"
  },
  "DraftBranchPicker.sendingSwitchesFromTo": {
    "zh": "发送时会把 {project} 从 {value2} 切到 {value3}{shared}",
    "en": "Sending switches {project} from {value2} to {value3}{shared}"
  },
  "DraftBranchPicker.currentCommit": {
    "zh": "当前提交",
    "en": "Current commit"
  },
  "EnvironmentNotice.view": {
    "zh": "查看",
    "en": "View"
  },
  "FileEditor.fileDoesNotExistItMayHaveBeen": {
    "zh": "文件不存在，可能已被移动或删除。",
    "en": "File does not exist. It may have been moved or deleted."
  },
  "FileEditor.thisIsADirectoryAndCannotBeOpened": {
    "zh": "这是一个目录，无法作为文本打开。",
    "en": "This is a directory and cannot be opened as text."
  },
  "FileEditor.thisFileIsNotUtf8TextAnd": {
    "zh": "此文件不是 UTF-8 文本，暂不支持内置编辑。",
    "en": "This file is not UTF-8 text and cannot be edited here."
  },
  "FileEditor.thisFileExceeds2MibAndCannotBe": {
    "zh": "文件超过 2 MiB，无法内置编辑。",
    "en": "This file exceeds 2 MiB and cannot be edited here."
  },
  "FileEditor.cannotReadFileCheckAccessPermissions": {
    "zh": "无法读取文件，请检查访问权限。",
    "en": "Cannot read file. Check access permissions."
  },
  "FileEditor.readingFile": {
    "zh": "正在读取文件…",
    "en": "Reading file…"
  },
  "FileEditor.fileLocation": {
    "zh": "文件位置",
    "en": "File location"
  },
  "FileEditor.resizeFileTree": {
    "zh": "调整文件树宽度",
    "en": "Resize file tree"
  },
  "FileEditor.hasUnsavedChangesCloseAndDiscardThem": {
    "zh": "{value1} 有未保存的修改，确定关闭并丢弃吗？",
    "en": "{value1} has unsaved changes. Close and discard them?"
  },
  "FileEditor.clickAFileInTheChatToPreview": {
    "zh": "点击聊天中的文件即可预览。",
    "en": "Click a file in the chat to preview it."
  },
  "FileEditor.collapseFileTree": {
    "zh": "收起文件树",
    "en": "Collapse file tree"
  },
  "FileEditor.openFileTree": {
    "zh": "打开文件树",
    "en": "Open file tree"
  },
  "FileEditor.openFiles": {
    "zh": "已打开的文件",
    "en": "Open files"
  },
  "FileEditor.unsaved": {
    "zh": "{value1}（未保存）",
    "en": "{value1} (unsaved)"
  },
  "FileEditor.closeFile": {
    "zh": "关闭文件 {value1}{value2}",
    "en": "Close file {value1}{value2}"
  },
  "FileEditor.unsaved_948": {
    "zh": "（未保存）",
    "en": "(unsaved)"
  },
  "FileEditor.searchFileContents": {
    "zh": "搜索文件内容",
    "en": "Search file contents"
  },
  "FileEditor.moreActions": {
    "zh": "更多操作",
    "en": "More actions"
  },
  "FileEditor.fileActions": {
    "zh": "文件操作",
    "en": "File actions"
  },
  "FileEditor.save": {
    "zh": "保存",
    "en": "Save"
  },
  "FileEditor.disableWordWrap": {
    "zh": "关闭自动换行",
    "en": "Disable word wrap"
  },
  "FileEditor.wordWrap": {
    "zh": "自动换行",
    "en": "Word wrap"
  },
  "DocumentPreview.loading": {
    "zh": "正在读取…",
    "en": "Loading\u2026"
  },
  "DocumentPreview.failed": {
    "zh": "无法预览文件",
    "en": "Unable to preview file"
  },
  "DocumentPreview.tooLarge": {
    "zh": "文件超过预览上限（32 MB）",
    "en": "File exceeds preview limit (32 MB)"
  },
  "DocumentPreview.conversionUnavailable": {
    "zh": "未找到 DSH 文档转换组件",
    "en": "DSH document converter not found"
  },
  "DocumentPreview.empty": {
    "zh": "空表格",
    "en": "Empty table"
  },
  "DocumentPreview.previousPage": {
    "zh": "上一页",
    "en": "Previous page"
  },
  "DocumentPreview.nextPage": {
    "zh": "下一页",
    "en": "Next page"
  },
  "DocumentPreview.zoomIn": {
    "zh": "放大",
    "en": "Zoom in"
  },
  "DocumentPreview.zoomOut": {
    "zh": "缩小",
    "en": "Zoom out"
  },
  "DocumentPreview.fitWidth": {
    "zh": "适应宽度",
    "en": "Fit width"
  },
  "DocumentPreview.page": {
    "zh": "第 {page} 页",
    "en": "Page {page}"
  },
  "DocumentPreview.cellValue": {
    "zh": "单元格内容",
    "en": "Cell contents"
  },
  "DocumentPreview.previousRows": {
    "zh": "上一批",
    "en": "Previous rows"
  },
  "DocumentPreview.nextRows": {
    "zh": "下一批",
    "en": "Next rows"
  },
  "FileEditor.viewMode": {
    "zh": "{value1} 显示方式",
    "en": "{value1} view mode"
  },
  "FileEditor.source": {
    "zh": "源码",
    "en": "Source"
  },
  "FileEditor.selectAFileOnTheLeft": {
    "zh": "从左侧选择文件。",
    "en": "Select a file on the left."
  },
  "FileEditor.openTheFileTreeToSelectAFile": {
    "zh": "打开文件树选择文件。",
    "en": "Open the file tree to select a file."
  },
  "FileImage.imagePreview": {
    "zh": "图片预览",
    "en": "Image preview"
  },
  "FileImage.cannotPreviewImageItMayHaveBeenMoved": {
    "zh": "无法预览图片。文件可能已移动、损坏或大于 32 MiB。",
    "en": "Cannot preview image. It may have been moved, corrupted, or exceed 32 MiB."
  },
  "FileImage.viewFullImage": {
    "zh": "查看大图 {name}",
    "en": "View full image {name}"
  },
  "FileImage.clickToViewFullImage": {
    "zh": "点击查看大图",
    "en": "Click to view full image"
  },
  "FileImage.loadingImage": {
    "zh": "正在加载图片…",
    "en": "Loading image…"
  },
  "FileMarkdown.image": {
    "zh": "图片",
    "en": "Image"
  },
  "FileMenu.openInSidebar": {
    "zh": "在侧栏打开",
    "en": "Open in sidebar"
  },
  "FileMenu.openFolder": {
    "zh": "打开文件夹",
    "en": "Open folder"
  },
  "FileMenu.openContainingFolder": {
    "zh": "打开所在文件夹",
    "en": "Open containing folder"
  },
  "FileMenu.copyAbsolutePath": {
    "zh": "复制绝对路径",
    "en": "Copy absolute path"
  },
  "FileMenu.copyProjectRelativePath": {
    "zh": "复制项目相对路径",
    "en": "Copy project-relative path"
  },
  "FileMenu.showIn": {
    "zh": "在{FILE_MANAGER}中显示",
    "en": "Show in {FILE_MANAGER}"
  },
  "FileMenu.openWithSystemDefaultApp": {
    "zh": "用系统默认应用打开",
    "en": "Open with system default app"
  },
  "FileMenu.saveCopyAndOpen": {
    "zh": "保存副本并打开",
    "en": "Save a copy and open"
  },
  "FileSource.fold": {
    "zh": "折叠",
    "en": "Fold"
  },
  "FileSource.expand": {
    "zh": "展开",
    "en": "Expand"
  },
  "FileSource.foldedCode": {
    "zh": "已折叠的代码",
    "en": "Folded code"
  },
  "FileSource.saveFailedFileChangedOnDisk": {
    "zh": "保存失败：文件已在磁盘上被修改。",
    "en": "Save failed: file changed on disk."
  },
  "FileSource.fileChangedOnDiskAndYouHaveUnsaved": {
    "zh": "文件已在磁盘上被修改，你有未保存的修改。",
    "en": "File changed on disk and you have unsaved changes."
  },
  "FileSource.reload": {
    "zh": "重新载入",
    "en": "Reload"
  },
  "FileSource.discardUnsavedChangesAndReloadTheFileFrom": {
    "zh": "丢弃未保存的修改，重新载入磁盘上的文件？",
    "en": "Discard unsaved changes and reload the file from disk?"
  },
  "FileSource.overwrite": {
    "zh": "覆盖",
    "en": "Overwrite"
  },
  "FileSource.keepMyChanges": {
    "zh": "保留我的修改",
    "en": "Keep my changes"
  },
  "FileSource.markdownPreview": {
    "zh": "Markdown 预览",
    "en": "Markdown preview"
  },
  "FileSource.renderingMarkdown": {
    "zh": "正在渲染 Markdown…",
    "en": "Rendering Markdown…"
  },
  "FileSource.fileContent": {
    "zh": "文件内容",
    "en": "File content"
  },
  "FileSource.copyAllContent": {
    "zh": "复制全部内容",
    "en": "Copy all content"
  },
  "FileTree.filterFiles": {
    "zh": "筛选文件",
    "en": "Filter files"
  },
  "FileTree.filterHint": {
    "zh": "筛选已展开的文件；以 ? 开头搜索整个项目。按 ↓ 进入文件树，第一行按 ↑ 回到这里，在行上按 Esc 清空筛选",
    "en": "Filter expanded files; start with ? to search the whole project. Press Down to enter the tree, Up from its first row to return here, Escape on a row to clear the filter"
  },
  "FileTree.filterShort": {
    "zh": "筛选",
    "en": "Filter"
  },
  "FileTree.loadingFolders": {
    "zh": "正在加载文件夹…",
    "en": "Loading folders…"
  },
  "FileTree.refresh": {
    "zh": "刷新文件",
    "en": "Refresh files"
  },
  "FileTree.folderEmpty": {
    "zh": "文件夹为空。",
    "en": "Empty folder."
  },
  "FileTree.projectFiles": {
    "zh": "项目文件",
    "en": "Project files"
  },
  "FileTree.cannotRead": {
    "zh": "无法读取",
    "en": "Cannot read"
  },
  "FileTree.noMatchingFiles": {
    "zh": "没有匹配的文件",
    "en": "No matching files"
  },
  "FileTree.searching": {
    "zh": "正在搜索…",
    "en": "Searching…"
  },
  "FileTree.searchFailed": {
    "zh": "搜索失败，可点刷新重试。",
    "en": "Search failed. Refresh to try again."
  },
  "FileTree.enterSearchQuery": {
    "zh": "输入文件名或路径，搜索整个项目。",
    "en": "Type a file name or path to search the project."
  },
  "FileTree.noMatchesInExpandedFoldersStartWithTo": {
    "zh": "没有匹配项。",
    "en": "No matches."
  },
  "FileTree.searchWholeProject": {
    "zh": "搜索整个项目",
    "en": "Search the whole project"
  },
  "GitInspector.loadingProject": {
    "zh": "正在读取项目…",
    "en": "Loading project…"
  },
  "GitInspector.gitProject": {
    "zh": "Git 项目",
    "en": "Git project"
  },
  "GitInspector.additionalProjects": {
    "zh": "附加项目",
    "en": "Additional projects"
  },
  "GitInspector.restoreGitPanel": {
    "zh": "还原 Git 面板",
    "en": "Restore Git panel"
  },
  "GitInspector.maximizeGitPanel": {
    "zh": "最大化 Git 面板",
    "en": "Maximize Git panel"
  },
  "GitInspector.notConnectedToCore": {
    "zh": "尚未连接 core",
    "en": "Not connected to core"
  },
  "GitInspector.mergeConflictsFoundResolveTheFilesListedBelow": {
    "zh": "Merge 出现冲突，请处理下面列出的文件。",
    "en": "Merge conflicts found. Resolve the files listed below."
  },
  "GitInspector.gitOperationCompleted": {
    "zh": "Git 操作已完成。",
    "en": "Git operation completed."
  },
  "GitInspector.committed": {
    "zh": "已提交「{value1}」{value2}。",
    "en": "Committed “{value1}”{value2}."
  },
  "GitInspector.andPushed": {
    "zh": "并推送",
    "en": "and pushed"
  },
  "GitInspector.viewHistory": {
    "zh": "查看历史",
    "en": "View history"
  },
  "GitInspector.switchToThisBranch": {
    "zh": "切换到此分支",
    "en": "Switch to this branch"
  },
  "GitInspector.newBranchFromHere": {
    "zh": "从此分支新建",
    "en": "New branch from here"
  },
  "GitInspector.compareWithCurrentBranch": {
    "zh": "与当前分支比较",
    "en": "Compare with current branch"
  },
  "GitInspector.mergeIntoCurrentBranch": {
    "zh": "合并到当前分支",
    "en": "Merge into current branch"
  },
  "GitInspector.deleteRemoteBranch": {
    "zh": "删除远端分支…",
    "en": "Delete remote branch…"
  },
  "GitInspector.deleteLocalBranch": {
    "zh": "删除本地分支…",
    "en": "Delete local branch…"
  },
  "GitInspector.copySha": {
    "zh": "复制 SHA",
    "en": "Copy SHA"
  },
  "GitInspector.copyCommitMessage": {
    "zh": "复制提交信息",
    "en": "Copy commit message"
  },
  "GitInspector.newBranchFromThisCommit": {
    "zh": "从此提交新建分支…",
    "en": "New branch from this commit…"
  },
  "GitInspector.newTag": {
    "zh": "新建标签…",
    "en": "New tag…"
  },
  "GitInspector.checkOutThisCommit": {
    "zh": "检出此提交…",
    "en": "Check out this commit…"
  },
  "GitInspector.loadingGit": {
    "zh": "正在读取 Git…",
    "en": "Loading Git…"
  },
  "GitInspector.thisProjectIsNotInAGitRepository": {
    "zh": "这个项目不在 Git 仓库中。",
    "en": "This project is not in a Git repository."
  },
  "GitInspector.noCommitsYet": {
    "zh": "尚无提交",
    "en": "No commits yet"
  },
  "GitInspector.noUpstream": {
    "zh": "无 upstream",
    "en": "No upstream"
  },
  "GitInspector.mergeIsUnfinished": {
    "zh": "Merge 尚未完成",
    "en": "Merge is unfinished"
  },
  "GitInspector.anotherGitOperationIsUnfinishedResolveItIn": {
    "zh": "其他 Git 操作尚未完成，请在终端处理",
    "en": "Another Git operation is unfinished. Resolve it in the terminal"
  },
  "GitInspector.openTerminal": {
    "zh": "打开终端",
    "en": "Open terminal"
  },
  "GitInspector.finishMerge": {
    "zh": "完成 Merge",
    "en": "Finish merge"
  },
  "GitInspector.abortMerge": {
    "zh": "中止 Merge…",
    "en": "Abort merge…"
  },
  "GitInspector.branches": {
    "zh": "▸ 分支",
    "en": "▸ Branches"
  },
  "GitInspector.branches_1024": {
    "zh": "▾ 分支",
    "en": "▾ Branches"
  },
  "GitInspector.allBranches": {
    "zh": "全部分支",
    "en": "All branches"
  },
  "GitInspector.addFavorite": {
    "zh": "添加收藏",
    "en": "Add to favorites"
  },
  "GitInspector.removeFavorite": {
    "zh": "取消收藏",
    "en": "Remove from favorites"
  },
  "GitInspector.addFavoriteFor": {
    "zh": "收藏分支 {name}",
    "en": "Add branch {name} to favorites"
  },
  "GitInspector.removeFavoriteFor": {
    "zh": "取消收藏分支 {name}",
    "en": "Remove branch {name} from favorites"
  },
  "GitInspector.favoritesOnly": {
    "zh": "仅显示收藏分支",
    "en": "Show favorite branches only"
  },
  "GitInspector.currentBranch": {
    "zh": "当前分支",
    "en": "Current branch"
  },
  "GitInspector.searchCommits": {
    "zh": "搜索提交",
    "en": "Search commits"
  },
  "GitInspector.subjectAuthorOrSha": {
    "zh": "标题、作者或 SHA",
    "en": "Subject, author, or SHA"
  },
  "GitInspector.backToHistory": {
    "zh": "← 返回历史",
    "en": "← Back to history"
  },
  "GitInspector.branches_1030": {
    "zh": "分支",
    "en": "Branches"
  },
  "GitInspector.commit": {
    "zh": "提交",
    "en": "Commit"
  },
  "GitInspector.push": {
    "zh": "推送",
    "en": "Push"
  },
  "GitInspector.fetch": {
    "zh": "获取",
    "en": "Fetch"
  },
  "GitInspector.update": {
    "zh": "更新",
    "en": "Update"
  },
  "GitInspector.pull": {
    "zh": "拉取",
    "en": "Pull"
  },
  "GitInspector.commitAndPush": {
    "zh": "提交并推送",
    "en": "Commit & Push"
  },
  "GitInspector.merge": {
    "zh": "合并",
    "en": "Merge"
  },
  "GitInspector.rebase": {
    "zh": "变基",
    "en": "Rebase"
  },
  "GitInspector.selectACommitToViewItsMessageFiles": {
    "zh": "选择提交查看说明、文件和 diff。",
    "en": "Select a commit to view its message, files, and diff."
  },
  "GitInspector.markResolved": {
    "zh": "标记已解决",
    "en": "Mark resolved"
  },
  "GitInspector.task": {
    "zh": "任务",
    "en": "Task"
  },
  "GitInspector.checkedOut": {
    "zh": "检出",
    "en": "Checked out"
  },
  "GitInspector.actionsFor": {
    "zh": "{value1} 的操作",
    "en": "Actions for {value1}"
  },
  "GitInspector.headCurrentBranch": {
    "zh": "HEAD · 当前分支",
    "en": "HEAD · Current branch"
  },
  "GitInspector.local": {
    "zh": "本地",
    "en": "Local"
  },
  "GitInspector.remote": {
    "zh": "远端",
    "en": "Remote"
  },
  "GitInspector.noMatchingBranches": {
    "zh": "没有匹配的分支。",
    "en": "No matching branches."
  },
  "GitInspector.noFavoriteBranches": {
    "zh": "还没有收藏的分支。",
    "en": "No favorite branches yet."
  },
  "GitInspector.noBranchesYet": {
    "zh": "还没有分支。",
    "en": "No branches yet."
  },
  "GitInspector.branchActions": {
    "zh": "分支操作",
    "en": "Branch actions"
  },
  "GitInspector.noMatchingCommits": {
    "zh": "没有匹配的提交。",
    "en": "No matching commits."
  },
  "GitInspector.loadingHistory": {
    "zh": "正在读取历史…",
    "en": "Loading history…"
  },
  "GitInspector.loadMore": {
    "zh": "加载更多",
    "en": "Load more"
  },
  "GitInspector.commitActions": {
    "zh": "提交操作",
    "en": "Commit actions"
  },
  "GitInspector.findingContainingBranches": {
    "zh": "正在查找所在分支…",
    "en": "Finding containing branches…"
  },
  "GitInspector.notOnAnyBranch": {
    "zh": "不在任何分支上",
    "en": "Not on any branch"
  },
  "GitInspector.onBranches": {
    "zh": "在 {value1} 个分支上：",
    "en": "On {value1} {value1, plural, one {branch} other {branches}}:"
  },
  "GitInspector.loadingCommit": {
    "zh": "正在读取提交…",
    "en": "Loading commit…"
  },
  "GitInspector.copyFullSha": {
    "zh": "复制完整 SHA",
    "en": "Copy full SHA"
  },
  "GitInspector.compareParentCommit": {
    "zh": "比较父提交 {value1}",
    "en": "Compare parent commit {value1}"
  },
  "GitInspector.compareParentCommit_1053": {
    "zh": "比较父提交",
    "en": "Compare parent commit"
  },
  "GitInspector.parent1": {
    "zh": "父提交 1",
    "en": "Parent 1"
  },
  "GitInspector.parent": {
    "zh": "父提交 {value1} · {value2}",
    "en": "Parent {value1} · {value2}"
  },
  "GitInspector.noFileChanges": {
    "zh": "没有文件改动。",
    "en": "No file changes."
  },
  "GitInspector.compareEndpointsDirectly": {
    "zh": "{value1}两端直接比较",
    "en": "{value1}Compare endpoints directly"
  },
  "GitInspector.comparing": {
    "zh": "正在比较…",
    "en": "Comparing…"
  },
  "GitInspector.currentBranchHasUniqueCommitsSelectedHasUnique": {
    "zh": "当前分支独有 {value1} 个提交 · 所选{what}独有 {value3} 个提交",
    "en": "Current branch has {value1} unique commits · Selected {what} has {value3} unique commits"
  },
  "GitInspector.bothEndpoints": {
    "zh": "两端",
    "en": "Both endpoints"
  },
  "GitInspector.commonAncestorToSelected": {
    "zh": "共同祖先到所选{what}",
    "en": "Common ancestor to selected {what}"
  },
  "GitInspector.selected": {
    "zh": "所选{what}",
    "en": "Selected {what}"
  },
  "GitInspector.onlyTheFirst100CommitsAreShownOpen": {
    "zh": "这里只显示前 100 个提交，完整记录请查看历史。",
    "en": "Only the first 100 commits are shown. Open history for the full list."
  },
  "GitInspector.newTag_1064": {
    "zh": "新建标签",
    "en": "New tag"
  },
  "GitInspector.checkOutCommit": {
    "zh": "检出提交",
    "en": "Check out commit"
  },
  "GitInspector.renameLocalBranch": {
    "zh": "重命名本地分支",
    "en": "Rename local branch"
  },
  "GitInspector.deleteBranch": {
    "zh": "删除分支",
    "en": "Delete branch"
  },
  "GitInspector.abortMerge_1068": {
    "zh": "中止 Merge",
    "en": "Abort merge"
  },
  "GitInspector.detachedHead": {
    "zh": "分离 HEAD",
    "en": "Detached HEAD"
  },
  "GitInspector.tagName": {
    "zh": "标签名",
    "en": "Tag name"
  },
  "GitInspector.branchName": {
    "zh": "分支名",
    "en": "Branch name"
  },
  "GitInspector.startingPoint": {
    "zh": "起点{value1}",
    "en": "Starting point{value1}"
  },
  "GitInspector.headCurrentCommit": {
    "zh": "HEAD · 当前提交",
    "en": "HEAD · Current commit"
  },
  "GitInspector.switchAfterCreating": {
    "zh": "{value1} 创建后切换",
    "en": "{value1} Switch after creating"
  },
  "GitInspector.createALightweightTagAtTheTagStays": {
    "zh": "在 {value1} {value2} 上创建本地轻量标签，不推送到远端。",
    "en": "Create a lightweight tag at {value1} {value2}. The tag stays local and is not pushed."
  },
  "GitInspector.checkOutWithDetachedHeadCreateABranch": {
    "zh": "检出 {value1} {value2} 后将进入分离 HEAD 状态。如需保留新提交，请先新建分支。切回分支即可退出。",
    "en": "Check out {value1} {value2} with detached HEAD. Create a branch to keep commits made here. Switch back to a branch to return."
  },
  "GitInspector.commitTitleBlankLineThenDetailsLeaveEmpty": {
    "zh": "首行写提交标题，空一行写说明。留空则由 Agent 用小模型生成并直接提交。",
    "en": "Commit title, a blank line, then details. Leave it empty and the Agent's small model writes one and commits"
  },
  "GitInspector.commitTitleBlankLineThenDetails": {
    "zh": "提交标题，空一行后填写说明",
    "en": "Commit title, a blank line, then details"
  },
  "GitInspector.commitAllChangesInThisRepositoryLocalCommits": {
    "zh": "提交这个仓库的全部改动。推送失败时，本地提交保留。",
    "en": "Commits every change in this repository. If the push fails, the local commit stays."
  },
  "GitInspector.repository": {
    "zh": "仓库：{value1}{value2}{value3}",
    "en": "Repository: {value1}{value2}{value3}"
  },
  "GitInspector.deleteRemote": {
    "zh": "删除远端 {value1}/{value2}",
    "en": "Delete remote {value1}/{value2}"
  },
  "GitInspector.safelyDeleteLocalGitRefusesIfItIs": {
    "zh": "删除本地 {value1}。未合并时 Git 会拒绝删除。",
    "en": "Safely delete local {value1}. Git refuses if it is not merged."
  },
  "GitInspector.typeTheFullRemoteBranchNameToConfirm": {
    "zh": "输入完整远端分支名确认{value1}",
    "en": "Type the full remote branch name to confirm{value1}"
  },
  "GitInspector.mergeIntoDivergedBranchesCreateAMergeCommit": {
    "zh": "将 {value1} 合入 {value2}。分叉时创建合并提交，遇到冲突时暂停。",
    "en": "Merge {value1} into {value2}. Diverged branches create a merge commit; conflicts are left for you to resolve."
  },
  "GitInspector.abortTheCurrentMergeAndDiscardItsConflict": {
    "zh": "中止合并将撤销本次合并及冲突处理。若 Git 拒绝中止，请在终端检查。",
    "en": "Abort the current merge and discard its conflict-resolution changes. Git refuses if it cannot safely restore the previous state; check in the terminal."
  },
  "GitInspector.processing": {
    "zh": "处理中…",
    "en": "Processing…"
  },
  "GitRefLabel.localBranch": {
    "zh": "本地分支",
    "en": "Local branch"
  },
  "GitRefLabel.remoteBranch": {
    "zh": "远程分支",
    "en": "Remote branch"
  },
  "GitRefLabel.tag": {
    "zh": "标签",
    "en": "Tag"
  },
  "GitRefLabel.currentCheckoutDetached": {
    "zh": "当前检出（游离）",
    "en": "Current checkout (detached)"
  },
  "GitRefLabel.branchesAndTagsContainingThisCommit": {
    "zh": "提交所在的分支和标签",
    "en": "Branches and tags containing this commit"
  },
  "HelperPanel.askASmallModelAboutSelectedContentOr": {
    "zh": "把选中的内容交给一个小模型去问或去办，不占主会话的上下文。",
    "en": "Ask a small model about selected content or give it a task without using main-conversation context."
  },
  "HelperPanel.startingHelper": {
    "zh": "正在启动小助手…",
    "en": "Starting helper…"
  },
  "HelperPanel.clearHelperHistoryAndStartANewConversation": {
    "zh": "清空小助手的聊天记录，开始一段新对话？",
    "en": "Clear helper history and start a new conversation?"
  },
  "HelperPanel.helper": {
    "zh": "小助手",
    "en": "Helper"
  },
  "HelperPanel.newConversation": {
    "zh": "新对话",
    "en": "New conversation"
  },
  "HelperTurnCost.cost": {
    "zh": "花费 {value1}",
    "en": "Cost {value1}"
  },
  "HelperTurnCost.tokensCostUnavailable": {
    "zh": "{value1} token · 花费未提供",
    "en": "{value1} {value1, plural, one {token} other {tokens}} · Cost unavailable"
  },
  "HelperTurnCost.usageUnavailable": {
    "zh": "用量未提供",
    "en": "Usage unavailable"
  },
  "HelperTurnCost.savedAbout": {
    "zh": " · 约省 {value1}",
    "en": " · Saved about {value1}"
  },
  "ImageStrip.view": {
    "zh": "查看{label}",
    "en": "View {label}"
  },
  "ImageStrip.image": {
    "zh": "图 {value1}",
    "en": "Image {value1}"
  },
  "ImageStrip.remove": {
    "zh": "移除{label}",
    "en": "Remove {label}"
  },
  "ImageStrip.addImages": {
    "zh": "＋ 添加图片",
    "en": "＋ Add images"
  },
  "ImageStrip.youCanAlsoPasteOrDragThemHere": {
    "zh": "也可以直接粘贴或拖进来",
    "en": "You can also paste or drag them here"
  },
  "ImageViewer.nameThisImageOptional": {
    "zh": "给图片起个名字（可选）",
    "en": "Name this image (optional)"
  },
  "ImageViewer.imageName": {
    "zh": "图片名字",
    "en": "Image name"
  },
  "ImageViewer.previousImage": {
    "zh": "上一张",
    "en": "Previous image"
  },
  "ImageViewer.cannotOpenImageFileDoesNotExistOr": {
    "zh": "图片打不开：文件不存在，或不是能显示的图片",
    "en": "Cannot open image: file does not exist or is not a displayable image"
  },
  "ImageViewer.loading": {
    "zh": "正在加载…",
    "en": "Loading…"
  },
  "ImageViewer.nextImage": {
    "zh": "下一张",
    "en": "Next image"
  },
  "ImageViewer.zoomAndRotate": {
    "zh": "缩放和旋转",
    "en": "Zoom and rotate"
  },
  "ImageViewer.zoomOut": {
    "zh": "缩小",
    "en": "Zoom out"
  },
  "ImageViewer.zoomOut_1114": {
    "zh": "缩小（-）",
    "en": "Zoom out (-)"
  },
  "ImageViewer.fitToWindow": {
    "zh": "适应窗口",
    "en": "Fit to window"
  },
  "ImageViewer.fitToWindow0": {
    "zh": "适应窗口（0）",
    "en": "Fit to window (0)"
  },
  "ImageViewer.zoomIn": {
    "zh": "放大（+）",
    "en": "Zoom in (+)"
  },
  "ImageViewer.rotateLeft": {
    "zh": "向左旋转",
    "en": "Rotate left"
  },
  "ImageViewer.rotateLeftShiftR": {
    "zh": "向左旋转（Shift+R）",
    "en": "Rotate left (Shift+R)"
  },
  "ImageViewer.rotateRight": {
    "zh": "向右旋转",
    "en": "Rotate right"
  },
  "ImageViewer.rotateRightR": {
    "zh": "向右旋转（R）",
    "en": "Rotate right (R)"
  },
  "Inspector.added": {
    "zh": "新增",
    "en": "Added"
  },
  "Inspector.modified": {
    "zh": "修改",
    "en": "Modified"
  },
  "Inspector.newFileNotYetTrackedByGit": {
    "zh": "新文件，还没加入 git",
    "en": "New file, not yet tracked by Git"
  },
  "Inspector.changes": {
    "zh": "变更",
    "en": "Changes"
  },
  "Inspector.rawData": {
    "zh": "原始数据",
    "en": "Raw data"
  },
  "Inspector.files": {
    "zh": "{value1} 个文件",
    "en": "{value1} {value1, plural, one {file} other {files}}"
  },
  "Inspector.showAsTree": {
    "zh": "按目录显示",
    "en": "Show as tree"
  },
  "Inspector.showAsList": {
    "zh": "平铺显示",
    "en": "Show as list"
  },
  "Inspector.newFile": {
    "zh": "新文件",
    "en": "New file"
  },
  "Inspector.binary": {
    "zh": "二进制",
    "en": "Binary"
  },
  "Inspector.diffLayout": {
    "zh": "差异布局",
    "en": "Diff layout"
  },
  "Inspector.diffLayoutAuto": {
    "zh": "自动",
    "en": "Auto"
  },
  "Inspector.diffLayoutAutoHint": {
    "zh": "检查器够宽时并排显示，窄时合在一起",
    "en": "Side by side when the inspector is wide enough, unified when narrow"
  },
  "Inspector.diffLayoutUnified": {
    "zh": "统一",
    "en": "Unified"
  },
  "Inspector.diffLayoutSplit": {
    "zh": "并排",
    "en": "Split"
  },
  "Inspector.backToFileList": {
    "zh": "返回文件列表",
    "en": "Back to file list"
  },
  "Inspector.loadingDiff": {
    "zh": "正在读取 diff…",
    "en": "Loading diff…"
  },
  "Inspector.thisFileIsNoLongerChangedItMay": {
    "zh": "这个文件已经不在改动里了，可能已经被还原或提交。",
    "en": "This file is no longer changed. It may have been reverted or committed."
  },
  "Inspector.failedToReadDiff": {
    "zh": "读取 diff 失败。",
    "en": "Failed to read diff."
  },
  "Inspector.viewThisTurnSEdits": {
    "zh": "查看本轮的编辑",
    "en": "View this turn's edits"
  },
  "Inspector.diffTruncatedToTheFirst256kb": {
    "zh": "diff 太长，只显示了前 256KB。",
    "en": "Diff truncated to the first 256KB."
  },
  "InstalledAgentsSettings.copyCommand": {
    "zh": "复制命令",
    "en": "Copy command"
  },
  "InstalledAgentsSettings.versionUnknown": {
    "zh": "版本未知",
    "en": "Version unknown"
  },
  "InstalledAgentsSettings.disabled": {
    "zh": "已禁用",
    "en": "Disabled"
  },
  "InstalledAgentsSettings.signedIn": {
    "zh": "已登录",
    "en": "Signed in"
  },
  "InstalledAgentsSettings.notSignedIn": {
    "zh": "未登录",
    "en": "Not signed in"
  },
  "InstalledAgentsSettings.checkWhetherTheCliCanStart": {
    "zh": "{value1}。请检查 CLI 能否启动{value2}。",
    "en": "{value1}. Check whether the CLI can start{value2}."
  },
  "InstalledAgentsSettings.signIn": {
    "zh": "登录：",
    "en": "Sign in:"
  },
  "InstalledAgentsSettings.keepAtLeastOneAgentEnabled": {
    "zh": "至少保留一个启用的外部智能体",
    "en": "Keep at least one external agent enabled"
  },
  "InstalledAgentsSettings.cliNotFound": {
    "zh": "未找到 CLI",
    "en": "CLI not found"
  },
  "InstalledAgentsSettings.appDetectedInstallItsCliToUseIt": {
    "zh": "已检测到 {value1}，安装 CLI 后即可使用。",
    "en": "{value1} app detected. Install its CLI to use it in Curia."
  },
  "InstalledAgentsSettings.install": {
    "zh": "安装：",
    "en": "Install:"
  },
  "InstalledAgentsSettings.openingTerminal": {
    "zh": "正在打开终端…",
    "en": "Opening terminal…"
  },
  "InstalledAgentsSettings.viewInstallationProgress": {
    "zh": "查看安装进度",
    "en": "View installation progress"
  },
  "InstalledAgentsSettings.retryInstallation": {
    "zh": "重试安装",
    "en": "Retry installation"
  },
  "InstalledAgentsSettings.installInTerminal": {
    "zh": "在终端安装",
    "en": "Install in terminal"
  },
  "InstalledAgentsSettings.viewInstallationOutput": {
    "zh": "查看安装输出",
    "en": "View installation output"
  },
  "InstalledAgentsSettings.installationFailedExitCodeReviewOutputAndRetry": {
    "zh": "安装失败（退出码 {value1}），可查看输出后重试。",
    "en": "Installation failed (exit code {value1}). Review output and retry."
  },
  "InstalledAgentsSettings.unknown": {
    "zh": "未知",
    "en": "Unknown"
  },
  "InstalledAgentsSettings.installationCommandFinishedIfCliIsStillMissing": {
    "zh": "安装命令已结束。若仍找不到 CLI，请检查 PATH 后重新检测。",
    "en": "Installation command finished. If CLI is still missing, check PATH and scan again."
  },
  "InstalledAgentsSettings.appFoundAgentCommandNotFound": {
    "zh": "仅发现应用 · 未找到外部智能体命令",
    "en": "App found · External agent command not found"
  },
  "InstalledAgentsSettings.commandResponded": {
    "zh": "命令已响应{value1}",
    "en": "Command responded{value1}"
  },
  "InstalledAgentsSettings.versionNotRecognized": {
    "zh": " · 版本未识别",
    "en": " · Version not recognized"
  },
  "InstalledAgentsSettings.commandFoundCannotVerifyVersionThroughWindowsCommand": {
    "zh": "已找到命令，Windows 命令脚本无法验证版本。",
    "en": "Command found · Cannot verify version through Windows command shim"
  },
  "InstalledAgentsSettings.commandFoundVersionCheckFailedMayNotStart": {
    "zh": "找到命令 · 版本检测失败，可能无法启动",
    "en": "Command found · Version check failed; may not start"
  },
  "InstalledAgentsSettings.commandFoundVersionNotVerified": {
    "zh": "找到命令 · 尚未验证版本",
    "en": "Command found · Version not verified"
  },
  "InstalledAgentsSettings.notSupportedYet": {
    "zh": "暂未支持",
    "en": "Not supported yet"
  },
  "InstalledAgentsSettings.app": {
    "zh": "应用",
    "en": "App"
  },
  "InstalledAgentsSettings.scanAgainAfterInstallingOrSigningIn": {
    "zh": "装好或登录后，重新查一遍",
    "en": "Scan again after installing or signing in"
  },
  "InstalledAgentsSettings.scanning": {
    "zh": "检测中…",
    "en": "Scanning…"
  },
  "InstalledAgentsSettings.scanAgain": {
    "zh": "重新检测",
    "en": "Scan again"
  },
  "InstalledAgentsSettings.notScannedYet": {
    "zh": "还没有检测。",
    "en": "Not scanned yet."
  },
  "InstalledAgentsSettings.installed": {
    "zh": "已安装",
    "en": "Installed"
  },
  "InstalledAgentsSettings.availableToInstall": {
    "zh": "可安装",
    "en": "Available to install"
  },
  "InstalledAgentsSettings.guideTitle": {
    "zh": "第一次配置？",
    "en": "First time?"
  },
  "InstalledAgentsSettings.guideReady": {
    "zh": "现在可用：{value1}",
    "en": "Ready now: {value1}"
  },
  "InstalledAgentsSettings.guideNone": {
    "zh": "还没有可直接用的智能体。",
    "en": "No agent is ready yet."
  },
  "InstalledAgentsSettings.guideStep1Title": {
    "zh": "选智能体",
    "en": "Pick an agent"
  },
  "InstalledAgentsSettings.guideStep1": {
    "zh": "没有的到「可安装」点「在终端安装」；自己装就点「复制命令并打开终端」，装完点「重新检测」。",
    "en": "For missing agents, choose Install in terminal; otherwise copy the command and run it in the terminal. Then Scan again."
  },
  "InstalledAgentsSettings.guideStep2Title": {
    "zh": "登录或配服务商",
    "en": "Sign in or add a provider"
  },
  "InstalledAgentsSettings.guideStep2": {
    "zh": "有「登录」直接点；Kimi 等点「打开终端」；要服务商的去「服务商」填 API Key。",
    "en": "Choose Sign in when shown; for Kimi and others, open the terminal; for provider agents, add an API key under Providers."
  },
  "InstalledAgentsSettings.guideStep3Title": {
    "zh": "开始聊天",
    "en": "Start chatting"
  },
  "InstalledAgentsSettings.guideStep3": {
    "zh": "新建会话，在输入框下方切换智能体。",
    "en": "Start a new conversation and switch agents below the composer."
  },
  "InstalledAgentsSettings.signInNow": {
    "zh": "登录",
    "en": "Sign in"
  },
  "InstalledAgentsSettings.openProviders": {
    "zh": "去服务商设置",
    "en": "Open model providers"
  },
  "InstalledAgentsSettings.openTerminal": {
    "zh": "打开终端",
    "en": "Open terminal"
  },
  "InstalledAgentsSettings.copyCommandOpenTerminal": {
    "zh": "复制命令并打开终端",
    "en": "Copy command and open terminal"
  },
  "InstalledAgentsSettings.commandCopiedOpenTerminal": {
    "zh": "已复制，到终端粘贴运行",
    "en": "Copied — paste it in the terminal"
  },
  "InstalledAgentsSettings.foundOnThisComputerButCannotRunIn": {
    "zh": "能检测版本，登录和聊天功能仍需验证。",
    "en": "A version response does not confirm sign-in or chat support."
  },
  "InstalledAgentsSettings.antumiSearchesTheseDirectoriesForCommands": {
    "zh": "命令搜索路径（{value1} 个）",
    "en": "Curia searches these directories for commands ({value1})"
  },
  "InstalledAgentsSettings.pathUsedByCoreAndAgentsPlusCommon": {
    "zh": "后台和 Agent 使用以下 PATH，并搜索常见应用目录；CLI 装在其他位置时请加入 PATH。",
    "en": "PATH used by core and agents, plus common app folders. If a CLI is elsewhere, add it to PATH."
  },
  "NewTaskDialog.createdManually": {
    "zh": "新建任务",
    "en": "New task"
  },
  "NewTaskDialog.restoreWindow": {
    "zh": "还原窗口",
    "en": "Restore window"
  },
  "NewTaskDialog.expandWindow": {
    "zh": "展开窗口",
    "en": "Expand window"
  },
  "NewTaskDialog.taskTitle": {
    "zh": "任务标题",
    "en": "Task title"
  },
  "NewTaskDialog.taskDetails": {
    "zh": "任务详情",
    "en": "Task details"
  },
  "NewTaskDialog.addDetailsMarkdownSupported": {
    "zh": "任务详情…",
    "en": "Task details…"
  },
  "NewTaskDialog.assignee": {
    "zh": "执行者",
    "en": "Assignee"
  },
  "NewTaskDialog.developmentSquad": {
    "zh": "团队",
    "en": "Team"
  },
  "NewTaskDialog.moreOptions": {
    "zh": "更多选项",
    "en": "More options"
  },
  "NewTaskDialog.moreTaskOptions": {
    "zh": "更多任务选项",
    "en": "More task options"
  },
  "NewTaskDialog.dependencies": {
    "zh": "依赖任务",
    "en": "Dependencies"
  },
  "NewTaskDialog.dependencies_1266": {
    "zh": "依赖 {value1} 项",
    "en": "{value1} {value1, plural, one {dependency} other {dependencies}}"
  },
  "NewTaskDialog.addImagesOrPasteOrDragThemHere": {
    "zh": "添加图片，也可以直接粘贴或拖入",
    "en": "Add images, or paste or drag them here"
  },
  "NewTaskDialog.createMore": {
    "zh": "{value1}{value2}创建更多",
    "en": "{value1}{value2}Create more"
  },
  "NewTaskDialog.created": {
    "zh": "已创建「{lastCreated}」",
    "en": "Created “{lastCreated}”"
  },
  "NewTaskDialog.saveTask": {"zh": "仅创建", "en": "Create only"},
  "NewTaskDialog.createAndLaunch": {"zh": "创建并启动", "en": "Create and start"},
  "NewTaskDialog.chooseProjectToLaunch": {"zh": "先选择项目", "en": "Choose a project first"},
  "OpenWithButton.openWith": {
    "zh": "用 {value1} 打开",
    "en": "Open with {value1}"
  },
  "OpenWithButton.openWithDefaultApp": {
    "zh": "用默认应用打开",
    "en": "Open with default app"
  },
  "OpenWithButton.openWithAnotherApp": {
    "zh": "用其他方式打开",
    "en": "Open with another app"
  },
  "OverviewView.routines": {
    "zh": "定时任务",
    "en": "Routines"
  },
  "OverviewView.assignToAgent": {
    "zh": "交给 Agent",
    "en": "Assign to Agent"
  },
  "OverviewView.pleaseHandleThisToDoAndMarkIt": {
    "zh": "请处理这一项待办，做完后在待办里把它勾掉。",
    "en": "Please handle this to-do and mark it complete when finished."
  },
  "OverviewView.allDone": {
    "zh": "都做完了",
    "en": "All done"
  },
  "OverviewView.starting": {
    "zh": "正在开始",
    "en": "Starting"
  },
  "PanelSeparator.resize": {
    "zh": "调整{panelName}宽度",
    "en": "Resize {panelName}"
  },
  "PanelSeparator.uses": {
    "zh": "{panelName}占 {value2}%",
    "en": "{panelName} uses {value2}%"
  },
  "PlanComments.commentOnThisPlanPassage": {
    "zh": "评论这段计划",
    "en": "Comment on this plan passage"
  },
  "PortsPanel.listening": {
    "zh": "监听中",
    "en": "Listening"
  },
  "PortsPanel.openPage": {
    "zh": "{value1}打开页面",
    "en": "{value1}Open page"
  },
  "PortsPanel.terminal": {
    "zh": "{value1}终端",
    "en": "{value1}Terminal"
  },
  "PortsPanel.thisIsAnAgentProcessAndCannotBe": {
    "zh": "这是 Agent 的进程，不能从端口面板停止",
    "en": "This is an Agent process and cannot be stopped from the ports panel"
  },
  "PortsPanel.stopServiceOnPort": {
    "zh": "停止端口 {value1} 的服务",
    "en": "Stop service on port {value1}"
  },
  "PortsPanel.stop": {
    "zh": "停止 {value1}（端口 {value2}）？",
    "en": "Stop {value1} (port {value2})?"
  },
  "PortsPanel.service": {
    "zh": "服务",
    "en": "Service"
  },
  "PortsPanel.theTerminalTabWillBeKept": {
    "zh": "终端标签保留。",
    "en": "The terminal tab will be kept."
  },
  "PortsPanel.stopService": {
    "zh": "停止服务",
    "en": "Stop service"
  },
  "PortsPanel.ports": {
    "zh": "端口",
    "en": "Ports"
  },
  "PortsPanel.port": {
    "zh": "{value1}端口 {value2}",
    "en": "{value1}Port {value2}"
  },
  "PortsPanel.hidePorts": {
    "zh": "隐藏端口",
    "en": "Hide ports"
  },
  "PortsPanel.portScope": {
    "zh": "端口范围",
    "en": "Port scope"
  },
  "PortsPanel.allTasksAndConversations": {
    "zh": "全部任务与会话",
    "en": "All tasks and conversations"
  },
  "PortsPanel.currentTask": {
    "zh": "当前任务",
    "en": "Current task"
  },
  "PortsPanel.currentConversation": {
    "zh": "当前会话",
    "en": "Current conversation"
  },
  "PortsPanel.discovering": {
    "zh": "正在发现…",
    "en": "Discovering…"
  },
  "PortsPanel.findingListeningPorts": {
    "zh": "正在查找监听端口…",
    "en": "Finding listening ports…"
  },
  "PortsPanel.noListeningPortsFoundStartADevelopmentService": {
    "zh": "未发现 Curia 终端或智能体启动的监听端口。可在终端启动开发服务。",
    "en": "No listening ports from Curia terminals or agents. Start a development service in a terminal."
  },
  "PortsPanel.notConnected": {
    "zh": "尚未连接到 Curia core，正在重连…",
    "en": "Not connected to Curia core; reconnecting…"
  },
  "PortsPanel.unsupported": {
    "zh": "当前 Curia Core 不支持端口面板，请更新后重启。",
    "en": "This Curia core does not support the ports panel; update and restart."
  },
  "PortsPanel.noPortsInScope": {
    "zh": "当前任务或会话没有监听端口。",
    "en": "No listening ports in this task or conversation."
  },
  "PortsPanel.showAllPorts": {
    "zh": "查看全部端口",
    "en": "Show all ports"
  },
  "PortsPanel.copyAddress": {
    "zh": "复制地址",
    "en": "Copy address"
  },
  "ProjectConfigDialog.copyFiles": {
    "zh": "复制 {value1} 个文件",
    "en": "Copy {value1} {value1, plural, one {file} other {files}}"
  },
  "ProjectConfigDialog.filesToCopy": {
    "zh": "复制的文件",
    "en": "Files to copy"
  },
  "ProjectConfigDialog.projectTypeNotRecognizedUseTheExamplesIn": {
    "zh": "未识别项目类型，请手动填写。",
    "en": "Project type not recognized. Use the examples in the fields as a guide."
  },
  "ProjectConfigDialog.allFieldsAlreadyHaveValuesNothingChangedClear": {
    "zh": "可自动填写的字段已有内容。要替换，请先清空对应字段。",
    "en": "All fields already have values; nothing changed. Clear a field to replace it with a suggested command."
  },
  "ProjectConfigDialog.basedOn": {
    "zh": "按 {value1} ",
    "en": "Based on {value1} "
  },
  "ProjectConfigDialog.filledReviewTheCommandsBeforeSaving": {
    "zh": "{by}填入{value2}。保存前请检查命令。",
    "en": "{by}filled {value2}. Review the commands before saving."
  },
  "ProjectConfigDialog.saveFailed": { "zh": "保存失败，请重试。", "en": "Could not save. Try again." },
  "ProjectConfigDialog.setupName": { "zh": "准备命令", "en": "Setup" },
  "ProjectConfigDialog.checkName": { "zh": "验收命令", "en": "Check" },
  "ProjectConfigDialog.suggestFailed": { "zh": "生成建议失败，请重试。", "en": "Could not suggest from the project. Try again." },
  "AgentCallResume.checkFailed": { "zh": "无法检查这次委派现在的状态。", "en": "Could not check the state of this call." },
  "AgentCallResume.resumeFailed": { "zh": "继续这次委派失败。", "en": "Could not resume the call." },
  "PullRequest.checkFailed": { "zh": "检查分支失败", "en": "Could not check the branches" },
  "PullRequest.createFailed": { "zh": "创建 Pull Request 失败", "en": "Could not create the pull request" },
  "ProjectConfigDialog.projectConfiguration": {
    "zh": "项目配置",
    "en": "Project configuration"
  },
  "ProjectConfigDialog.inspectingProject": {
    "zh": "正在看项目…",
    "en": "Inspecting project…"
  },
  "ProjectConfigDialog.suggestFromProject": {
    "zh": "按项目填入建议",
    "en": "Suggest from project"
  },
  "ProjectConfigDialog.cannotReadExistingFileSavingOverwritesItWith": {
    "zh": "无法读取现有文件：{value1}。保存将覆盖原文件。",
    "en": "Cannot read existing file: {value1}. Saving overwrites it with the contents below."
  },
  "ProjectConfigDialog.filesToCopyIntoANewWorktree": {
    "zh": "新建 worktree 时复制的文件 {value1}",
    "en": "Files to copy into a new worktree {value1}"
  },
  "ProjectConfigDialog.onePerLineRelativeToProjectRootE": {
    "zh": "· 每行一个，相对项目根目录，如 .env",
    "en": "· One per line, relative to project root, e.g. .env"
  },
  "ProjectConfigDialog.setupRunOnceAfterCreatingAWorktree": {
    "zh": "准备命令 · 新建 worktree 后运行一次 {value1}",
    "en": "setup · Run once after creating a worktree {value1}"
  },
  "ProjectConfigDialog.forExampleInstallDependencies": {
    "zh": "· 如安装依赖",
    "en": "· For example, install dependencies"
  },
  "ProjectConfigDialog.checkRunBeforeSubmittingATaskForReview": {
    "zh": "验收命令 · 任务提交验收前运行 {value1}",
    "en": "check · Run before submitting a task for review {value1}"
  },
  "ProjectConfigDialog.onFailureKeepRunningAndSendOutputTo": {
    "zh": "· 不通过就留在执行中，输出交给 Agent 修",
    "en": "· On failure, keep running and send output to Agent to fix"
  },
  "ProjectConfigDialog.commandsRunInYourLoginShellAtThe": {
    "zh": "命令在 worktree 根目录用登录 shell 运行，可用 $ANTUMI_ROOT_PATH（项目）和 $ANTUMI_WORKTREE_PATH。配置保存在项目中，提交到 Git 后可与协作者共用。清空所有字段会删除配置文件。",
    "en": "Commands run in your login shell at the worktree root. $ANTUMI_ROOT_PATH (project) and $ANTUMI_WORKTREE_PATH are available. Configuration is saved in the project; commit it to share with teammates using Curia. Clearing all fields deletes this file."
  },
  "ProjectPicker.noProject": {
    "zh": "无项目",
    "en": "No project"
  },
  "ProjectPicker.absoluteProjectPathEGIdeaprojectsApp": {
    "zh": "项目绝对路径",
    "en": "Absolute project path"
  },
  "ProjectPicker.projectPath": {
    "zh": "项目路径",
    "en": "Project path"
  },
  "ProjectPicker.add": {
    "zh": "添加",
    "en": "Add"
  },
  "ProjectPicker.addProject": {
    "zh": "添加项目",
    "en": "Add project"
  },
  "ProjectPicker.windowsFolder": { "zh": "Windows 文件夹", "en": "Windows folder" },
  "ProjectPicker.wslFolder": { "zh": "WSL 文件夹", "en": "WSL folder" },
  "ProjectPicker.chooseWindowsFolder": { "zh": "选择 Windows 文件夹", "en": "Choose Windows folder" },
  "ProjectPicker.chooseWslFolder": { "zh": "选择 WSL 文件夹", "en": "Choose WSL folder" },
  "ProjectPicker.recent": {
    "zh": "最近使用",
    "en": "Recent"
  },
  "ProjectPicker.removeFromRecentProjectsExistingTasksAndConversations": {
    "zh": "从最近使用中移除（不影响已有任务或会话）",
    "en": "Remove from recent projects (existing tasks and conversations are unaffected)"
  },
  "ProjectPicker.removeFromRecentProjects": {
    "zh": "从最近使用中移除 {value1}",
    "en": "Remove {value1} from recent projects"
  },
  "ProjectPicker.primaryProject": {
    "zh": "主项目：{value1}",
    "en": "Primary project: {value1}"
  },
  "ProjectPicker.rightClickToMakePrimary": {
    "zh": "右键可设为主项目",
    "en": "Right-click to make primary"
  },
  "ProjectPicker.primaryProjectIsFixedAfterTheConversationStarts": {
    "zh": "对话开始后不能更换主项目",
    "en": "Primary project is fixed after the conversation starts"
  },
  "ProjectPicker.primaryProject_1427": {
    "zh": "（主项目）",
    "en": "(Primary project)"
  },
  "ProjectPicker.removeProjectKeepsDirectoryAndExistingWorktrees": {
    "zh": "移除项目（不会删除目录或已有 worktree）",
    "en": "Remove project (keeps directory and existing worktrees)"
  },
  "ProjectPicker.remove": {
    "zh": "移除 {value1}",
    "en": "Remove {value1}"
  },
  "ProjectPicker.makePrimaryProject": {
    "zh": "设为主项目",
    "en": "Make primary project"
  },
  "ProjectPicker.noProject_1431": {
    "zh": "{value1}无项目",
    "en": "{value1}No project"
  },
  "ProjectPicker.addProject_1432": {
    "zh": "＋ 添加项目",
    "en": "＋ Add project"
  },
  "ProjectPicker.notSet": {
    "zh": "未设置",
    "en": "Not set"
  },
  "ProjectRunNotice.runningProjectSetupAgentStartsAfterward": {
    "zh": "正在运行项目的 setup，完成后 Agent 才开始",
    "en": "Running project setup; Agent starts afterward"
  },
  "ProjectRunNotice.runningProjectChecksSubmittingForReviewAfterThey": {
    "zh": "正在运行项目的检查，通过后提交验收",
    "en": "Running project checks; submitting for review after they pass"
  },
  "ProjectTrustDialog.runAfterCreatingAWorktree": {
    "zh": "新建 worktree 后运行",
    "en": "Run after creating a worktree"
  },
  "ProjectTrustDialog.runBeforeSubmittingForReview": {
    "zh": "提交验收前运行",
    "en": "Run before submitting for review"
  },
  "ProjectTrustDialog.runCommandsFromProjectConfiguration": {
    "zh": "运行项目配置的命令？",
    "en": "Run commands from project configuration?"
  },
  "ProjectTrustDialog.filesCopiedToTheNewWorktree": {
    "zh": "复制到新 worktree 的文件",
    "en": "Files copied to the new worktree"
  },
  "ProjectTrustDialog.commandsRunInYourLoginShellInsideThe": {
    "zh": "命令在 worktree 中用登录 shell 运行。命令变更后需重新确认。",
    "en": "Commands run in your login shell inside the worktree, just like in your terminal. You will be asked again if the commands change."
  },
  "ProjectTrustDialog.allowAndContinue": {
    "zh": "允许并继续",
    "en": "Allow and continue"
  },
  "RequestPopup.openInAntumi": {
    "zh": "在 Curia 中打开",
    "en": "Open in Curia"
  },
  "RequestPopup.collapseShowAgainForNewRequests": {
    "zh": "收起，有新的请求再弹出",
    "en": "Collapse; show again for new requests"
  },
  "RoutineEditor.hourly": {
    "zh": "每小时",
    "en": "Hourly"
  },
  "RoutineEditor.manual": {
    "zh": "手动",
    "en": "Manual"
  },
  "SelectionComment.commentOnThisPassage": {
    "zh": "评论这段…",
    "en": "Comment on this passage…"
  },
  "SelectionComment.commentOnThisPassageEnterToAddQuote": {
    "zh": "评论这段，回车加入引用",
    "en": "Comment on this passage; Enter to add quote"
  },
  "SelectionComment.addQuote": {
    "zh": "加入引用",
    "en": "Add quote"
  },
  "SelectionComment.addQuoteEnter": {
    "zh": "加入引用（Enter）",
    "en": "Add quote (Enter)"
  },
  "SelectionComment.selectedText": {
    "zh": "所选文字",
    "en": "Selected text"
  },
  "SessionTerminal.2mProcessExitedCode0m": {
    "zh": "\r\n\u001b[2m[进程已退出，code {value1}]\u001b[0m\r\n",
    "en": "\r\n\u001b[2m[Process exited, code {value1}]\u001b[0m\r\n"
  },
  "SessionTerminal.2mSessionEnded0m": {
    "zh": "\r\n\u001b[2m[会话已结束]\u001b[0m\r\n",
    "en": "\r\n\u001b[2m[Session ended]\u001b[0m\r\n"
  },
  "SessionTerminal.cannotConnectToSession": {
    "zh": "\r\n[无法连接会话：{value1}]\r\n",
    "en": "\r\n[Cannot connect to session: {value1}]\r\n"
  },
  "SettingsControls.decrease": {
    "zh": "减小",
    "en": "Decrease"
  },
  "SettingsControls.increase": {
    "zh": "增大",
    "en": "Increase"
  },
  "SettingsControls.resetToDefault": {
    "zh": "{label}恢复默认",
    "en": "Reset {label} to default"
  },
  "SettingsControls.resetToDefault_1523": {
    "zh": "恢复默认",
    "en": "Reset to default"
  },
  "SettingsPage.system": {
    "zh": "跟随系统",
    "en": "System"
  },
  "SettingsPage.light": {
    "zh": "浅色",
    "en": "Light"
  },
  "SettingsPage.dark": {
    "zh": "深色",
    "en": "Dark"
  },
  "SettingsPage.systemNotifications": {
    "zh": "系统通知",
    "en": "System notifications"
  },
  "RequestPopup.waitingOnYou": {"zh": "等你 {count}", "en": "{count} waiting"},
  "RequestPopup.agentsWorking": {"zh": "{count} 在跑", "en": "{count} working"},
  "RequestPopup.newReplies": {"zh": "{count} 条新回复", "en": "{count, plural, one {{count} new reply} other {{count} new replies}}"},
  "RequestPopup.replied": {"zh": "已回复", "en": "Replied"},
  "RequestPopup.agentsAtWork": {"zh": "在跑的 Agent", "en": "Agents at work"},
  "SettingsPage.automatic_1569": {
    "zh": "自动",
    "en": "Automatic"
  },
  "SettingsPage.starting": {
    "zh": "正在启动",
    "en": "Starting"
  },
  "SettingsPage.maximumConcurrentAgents": {
    "zh": "同时运行的 Agent 总数",
    "en": "Maximum concurrent Agents"
  },
  "SettingsPage.atTheLimitNewConversationsMustWaitAnd": {
    "zh": "满额时新会话和预约任务排队；调低不停止当前任务。",
    "en": "New chats and schedules queue at the limit. Lowering does not stop running tasks."
  },
  "SettingsPage.items": {
    "zh": "个",
    "en": "items"
  },
  "SettingsPage.concurrency": {
    "zh": "{value1} 同时运行",
    "en": "{value1} concurrency"
  },
  "SettingsPage.keepComputerAwake": {
    "zh": "保持电脑唤醒",
    "en": "Keep computer awake"
  },
  "SettingsPage.always": {
    "zh": "始终",
    "en": "Always"
  },
  "SettingsPage.whileAgentsWorkOrSchedulesArePending": {
    "zh": "Agent 工作时",
    "en": "While agents work"
  },
  "SettingsPage.letClaudeCodeUseYourChrome": {
    "zh": "让 Claude Code 操作你的 Chrome",
    "en": "Let Claude Code use your Chrome"
  },
  "SettingsPage.useTheClaudeInChromeExtensionToOpen": {
    "zh": "通过 Claude in Chrome 扩展控制已登录的 Chrome；需先安装扩展，新会话或重启 Claude Code 后生效。",
    "en": "Controls your signed-in Chrome through the Claude in Chrome extension. Install it first; applies to new or restarted Claude Code sessions."
  },
  "SettingsPage.letAgentsReadYourAntumiRecords": {
    "zh": "读取 Curia 记录",
    "en": "Let Agents read your Curia records"
  },
  "SettingsPage.agentsCanListAndReadYourConversationsTasks": {
    "zh": "可只读全部会话、任务和讨论。关闭立即生效。",
    "en": "Read-only access to all chats, tasks and groups. Disabling immediately blocks access."
  },
  "SettingsPage.connecting": {
    "zh": "连接中…",
    "en": "Connecting…"
  },
  "SettingsPage.waitingForCoreToStart": {
    "zh": "等待 core 启动",
    "en": "Waiting for core to start"
  },
  "SettingsPage.eachTaskRunsInItsOwnWorktreeWhich": {
    "zh": "独立工作目录（worktree）需要 Git。",
    "en": "Each task runs in its own worktree, which requires Git."
  },
  "SettingsPage.newTask": {
    "zh": "新建任务",
    "en": "New task"
  },
  "SettingsPage.appearance": {
    "zh": "外观",
    "en": "Appearance"
  },
  "SettingsPage.general": {
    "zh": "常规",
    "en": "General"
  },
  "SettingsPage.launchAtStartup": {
    "zh": "开机自启动",
    "en": "Launch at startup"
  },
  "SettingsPage.groupApp": {
    "zh": "应用",
    "en": "App"
  },
  "SettingsPage.groupIntegrations": {
    "zh": "模型与智能体",
    "en": "Models & agents"
  },
  "SettingsPage.groupNetwork": {"zh": "网络", "en": "Network"},
  "SettingsPage.groupGuide": { "zh": "引导", "en": "Guide" },
  "SettingsPage.groupPermissions": {
    "zh": "权限",
    "en": "Permissions"
  },
  "SettingsPage.terminal": {
    "zh": "终端",
    "en": "Terminal"
  },
  "SettingsPage.original": {
    "zh": "原文",
    "en": "Original"
  },
  "SettingsPage.translation": {
    "zh": "译文",
    "en": "Translation"
  },
  "SettingsPage.serviceWideReset": {
    "zh": "全员重置",
    "en": "Service-wide reset"
  },
  "SettingsPage.unexpectedExit": {
    "zh": "异常退出",
    "en": "Unexpected exit"
  },
  "SettingsPage.runAndPermissions": {"zh": "运行与权限", "en": "Run & permissions"},
  "SettingsPage.perAgentLimits": {"zh": "各智能体并发上限", "en": "Per-agent limits"},
  "SettingsPage.adjust": {"zh": "调整", "en": "Adjust"},
  "SettingsPage.permissions": {"zh": "权限", "en": "Permissions"},
  "SettingsPage.localAgents": {
    "zh": "智能体",
    "en": "Agents"
  },
  "SettingsPage.planning": {
    "zh": "规划",
    "en": "Planning"
  },
  "SettingsPage.cleanup": {
    "zh": "清理",
    "en": "Cleanup"
  },
  "SettingsPage.settingsCategories": {
    "zh": "设置分类",
    "en": "Settings categories"
  },
  "SettingsPage.back": {
    "zh": "{value1}返回",
    "en": "{value1}Back"
  },
  "Sidebar.resizeSidebar": {
    "zh": "调整侧边栏宽度",
    "en": "Resize sidebar"
  },
  "Sidebar.sidebarWidthPixels": {
    "zh": "侧边栏宽 {shown} 像素",
    "en": "Sidebar width {shown} pixels"
  },
  "Sidebar.mainMenu": { "zh": "主菜单", "en": "Main menu" },
  "Sidebar.showConversations": { "zh": "显示会话列表", "en": "Show conversation list" },
  "Sidebar.hideConversations": { "zh": "隐藏会话列表", "en": "Hide conversation list" },
  "TitleBar.new": { "zh": "新建", "en": "New" },
  "Sidebar.dragToResizeDoubleClickToReset": {
    "zh": "拖动调整宽度，双击恢复默认",
    "en": "Drag to resize; double-click to reset"
  },
  "SidebarDiscussions.deleteGroupChatMemberConversationsAndPostsAre": {
    "zh": "删除讨论「{value1}」？各成员的会话和发言记录一起删除，项目目录不会改动。",
    "en": "Delete discussion “{value1}”? Member conversations and posts are deleted together; project directories stay untouched."
  },
  "SidebarDiscussions.aMemberNeedsYourApproval": {
    "zh": "有成员在等你确认",
    "en": "A member needs your approval"
  },
  "SidebarDiscussions.aMemberIsSpeaking": {
    "zh": "有成员在发言",
    "en": "A member is speaking"
  },
  "SidebarDiscussions.actionsForGroupChat": {
    "zh": "讨论「{value1}」的操作",
    "en": "Actions for discussion “{value1}”"
  },
  "SidebarDiscussions.waitUntilMembersFinishOrPauseFirst": {
    "zh": "等成员说完，或先暂停",
    "en": "Wait until members finish, or pause first"
  },
  "SidebarDiscussions.deleteGroupChat": {
    "zh": "删除讨论",
    "en": "Delete discussion"
  },
  "SidebarSearch.clear": {
    "zh": "清空",
    "en": "Clear"
  },
  "SidebarTasks.tasks": {
    "zh": "任务{value1}",
    "en": "Tasks{value1}"
  },
  "SidebarTasks.needYourResponse": {
    "zh": "，{waiting} 个等你处理",
    "en": ", {waiting} need your response"
  },
  "SidebarTasks.tasksNeedYourResponse": {
    "zh": "{waiting} 个任务等你处理",
    "en": "{waiting} {waiting, plural, one {task} other {tasks}} need your response"
  },
  "SmallModelStats.unavailable": {
    "zh": "未提供",
    "en": "Unavailable"
  },
  "SourceInboxView._1782": {
    "zh": "{value1}年{day}",
    "en": "{day}/{value1}"
  },
  "SourceInboxView.viewConversation": {
    "zh": "看会话",
    "en": "View conversation"
  },
  "SourceInboxView.openTask": {
    "zh": "打开任务",
    "en": "Open task"
  },
  "SquadLaunchDialog.assignPlanningToSquad": {
    "zh": "交给团队执行规划",
    "en": "Assign planning to team"
  },
  "SquadLaunchDialog.assignToDevelopmentSquad": {
    "zh": "交给团队",
    "en": "Assign to team"
  },
  "SquadLaunchDialog.useASingleAgent": {
    "zh": "改用单 Agent",
    "en": "Use a single Agent"
  },
  "SquadLaunchDialog.chooseSquad": {
    "zh": "选择团队",
    "en": "Choose team"
  },
  "SquadLaunchDialog.members": {
    "zh": "{value1} 名成员",
    "en": "{value1} {value1, plural, one {member} other {members}}"
  },
  "SquadLaunchDialog.developmentPermissions": {
    "zh": "开发权限",
    "en": "Development permissions"
  },
  "SquadLaunchDialog.automatic": {
    "zh": "自动判断",
    "en": "Automatic"
  },
  "SquadLaunchDialog.planWithTheLeaderFirst": {
    "zh": "先和主持人规划",
    "en": "Plan with the team lead first"
  },
  "SquadLaunchDialog.leaderPlanUnsupported": {
    "zh": "当前后端不支持规划。可直接开始，或在外部智能体设置中更换后端。",
    "en": "The active backend does not support plan mode. Start directly or switch to a backend with plan mode in Settings → Local agents."
  },
  "SquadLaunchDialog.leaderReadOnlyUnsupported": {
    "zh": "主持人「{name}」的 {agent} 不支持只读，请更换智能体。",
    "en": "{name}, the team lead, uses {agent}, which does not support read-only mode. Choose an agent that supports it in team settings."
  },
  "SquadLaunchDialog.memberReadOnlyUnsupported": {
    "zh": "「{name}」的 {agent} 不支持只读，请更换智能体或改为开发测试。",
    "en": "Read-only member {name} uses {agent}, which does not support read-only mode. Change the agent or switch the member to development and testing in team settings."
  },
  "SquadLaunchDialog.editSquad": { "zh": "去修改团队", "en": "Edit team" },
  "SquadLaunchDialog.startDirectly": {
    "zh": "直接开始",
    "en": "Start directly"
  },
  "SquadLaunchDialog.theLeaderBreaksDownTaskDetailsAndAssigns": {
    "zh": "主持人按任务详情自己拆分，边做边派活。",
    "en": "The team lead breaks down task details and assigns work as it proceeds."
  },
  "SquadLaunchDialog.developmentPermissionsApplyAfterPlanApproval": {
    "zh": "开发权限在批准计划后生效。",
    "en": "Development permissions apply after plan approval."
  },
  "SquadLaunchDialog.thisProjectIsNotAGitRepositoryChanges": {
    "zh": "项目不是 Git 仓库，将直接修改原目录。",
    "en": "This project is not a Git repository. Changes are written directly to the original directory."
  },
  "SquadLaunchDialog.createADevelopmentSquadFirst": {
    "zh": "先创建团队",
    "en": "Create a team first"
  },
  "SquadLaunchDialog.startPlanning": {
    "zh": "开始规划",
    "en": "Start planning"
  },
  "SquadWorkPanel.developing": {
    "zh": "开发中",
    "en": "Developing"
  },
  "SquadWorkPanel.awaitingReview": {
    "zh": "待验收",
    "en": "Awaiting review"
  },
  "SquadWorkPanel.paused": {
    "zh": "已暂停",
    "en": "Paused"
  },
  "SquadWorkPanel.ended": {
    "zh": "已结束",
    "en": "Ended"
  },
  "SquadWorkPanel.working": {
    "zh": "在执行",
    "en": "Working"
  },
  "SquadWorkPanel.preparing": {
    "zh": "准备中",
    "en": "Preparing"
  },
  "SquadWorkPanel.queued": {
    "zh": "排队",
    "en": "Queued"
  },
  "SquadWorkPanel.idle": {
    "zh": "空闲",
    "en": "Idle"
  },
  "SquadWorkPanel.waitingForYourAnswer": {
    "zh": "{value1}等你回答",
    "en": "{value1}Waiting for your answer"
  },
  "SquadWorkPanel.queued_1859": {
    "zh": "{value1}排队",
    "en": "{value1}Queued"
  },
  "SquadWorkPanel.done": {
    "zh": "✓ 完成",
    "en": "✓ Done"
  },
  "SquadWorkPanel.failed": {
    "zh": "✕ 失败",
    "en": "✕ Failed"
  },
  "SquadWorkPanel.retried": {
    "zh": "已重试",
    "en": "Retried"
  },
  "SquadWorkPanel.openSConversation": {
    "zh": "打开{value1}的会话",
    "en": "Open {value1}'s conversation"
  },
  "SquadWorkPanel.leader": {
    "zh": "主持人",
    "en": "Team lead"
  },
  "SquadWorkPanel.pastRuns": {
    "zh": "历史运行",
    "en": "Past runs"
  },
  "SquadWorkPanel.resumeSquad": {
    "zh": "继续团队",
    "en": "Resume team"
  },
  "SquadWorkPanel.stopSquad": {
    "zh": "停止团队",
    "en": "Stop team"
  },
  "SquadWorkPanel.work": {
    "zh": "工作",
    "en": "Work"
  },
  "SquadWorkPanel.inProgress": {
    "zh": "{value1} 进行中",
    "en": "{value1} in progress"
  },
  "SquadWorkPanel.ended_1873": {
    "zh": "{value1} 已结束",
    "en": "{value1} ended"
  },
  "SquadWorkPanel.earlierEntries": {
    "zh": "更早的 {value1} 条",
    "en": "{value1} earlier entries"
  },
  "SquadWorkPanel.deliverySummary": {
    "zh": "交付摘要",
    "en": "Delivery summary"
  },
  "SquadWorkPanel.noSquadRunHistoryYet": {
    "zh": "还没有团队运行记录。",
    "en": "No team run history yet."
  },
  "Squads.readOnlyUnsupportedTag": { "zh": "不支持只读", "en": "No read-only support" },
  "Squads.leaderReadOnlyUnsupportedOption": { "zh": "不支持只读模式，不能担任主持人", "en": "Team leads require read-only support" },
  "Squads.leaderReadOnlyUnsupportedHint": {
    "zh": "{agent} 不支持只读，请更换主持人智能体。",
    "en": "{agent} does not support read-only mode. Choose an agent that supports it for the team lead."
  },
  "Squads.capabilityReadOnlyUnsupported": { "zh": "{agent} 不支持只读，仅可开发测试", "en": "{agent} supports development and testing only" },
  "Squads.cannotLeadReadOnlyUnsupported": { "zh": "{agent} 不支持只读，无法设为主持人", "en": "{agent} cannot lead because it lacks read-only support" },
  "Squads.leaderDevelop": {"zh":"主持人 · 开发/测试","en":"Host · development/testing"},
  "Squads.leaderReadOnly": {
    "zh": "主持人 · 只读",
    "en": "Team lead · Read only"
  },
  "Squads.developmentTesting": {
    "zh": "开发 / 测试",
    "en": "Development / testing"
  },
  "Squads.readOnlyAnalysis": {
    "zh": "只读分析",
    "en": "Read-only analysis"
  },
  "Squads.developmentSquads": {
    "zh": "团队",
    "en": "Teams"
  },
  "Squads.activeTab": {"zh":"使用中","en":"In use"},
  "Squads.profileMissing": {"zh":"「{name}」绑定的智能体已不存在，请解除或更换。","en":"The agent linked to “{name}” is missing. Unlink or change it."},
  "Squads.profileArchived": {"zh":"「{name}」绑定的智能体已归档，请解除或更换。","en":"The agent linked to “{name}” is archived. Unlink or change it."},
  "Squads.profileChannelOnly": {"zh":"「{name}」绑定的智能体仅用于聊天平台，请解除或更换。","en":"The agent linked to “{name}” is channel-only. Unlink or change it."},
  "Squads.noActiveSquads": {"zh":"暂无团队。","en":"No active teams."},
  "Squads.noArchivedSquads": {
    "zh": "没有归档的团队。",
    "en": "No archived teams."
  },
  "Squads.restoreSquad": {
    "zh": "恢复团队",
    "en": "Restore team"
  },
  "Squads.archiveSquad": {
    "zh": "归档团队",
    "en": "Archive team"
  },
  "Squads.edit": {
    "zh": "{value1}编辑",
    "en": "{value1}Edit"
  },
  "Squads.member": {
    "zh": "成员 {value1}",
    "en": "Member {value1}"
  },
  "Squads.teamMembers": {"zh": "团队成员", "en": "Team members"},
  "Squads.instructionsForTheLeader": {
    "zh": "主持人指令",
    "en": "Instructions for the team lead"
  },
  "Squads.runningTasksKeepTheirStartupConfigurationChangesHere": {
    "zh": "新配置从下次任务生效，当前任务不受影响。",
    "en": "Running tasks keep their startup configuration. Changes here apply the next time a task is assigned to this team."
  },
  "Squads.hostChoice": {"zh":"设为主持人：{name}","en":"Host: {name}"},
  "Squads.makeLeader": {
    "zh": "设为主持人",
    "en": "Make team lead"
  },
  "Squads.capability_1905": {
    "zh": "能力",
    "en": "Capability"
  },
  "Squads.readOnlyAnalysisReview": {
    "zh": "只读分析 / 审查",
    "en": "Read-only analysis / review"
  },
  "Squads.readAnalyzeAndReviewCodeWithoutEditingMultiple": {
    "zh": "只读分析和审查，可并行。",
    "en": "Read, analyze, and review code without editing; multiple members can run in parallel"
  },
  "Squads.editCodeAndRunTestsSequentiallyWithOther": {
    "zh": "修改代码与测试，开发成员串行。",
    "en": "Edit code and run tests, sequentially with other developers"
  },
  "Squads.memberSource": {"zh":"来源","en":"Source"},
  "Squads.memberEngine": {"zh":"智能体","en":"Agent"},
  "Squads.independentMember": {"zh":"独立配置","en":"Standalone"},
  "Squads.memberRulesShort": {"zh":"主持人可开发；至少一名开发成员。开发串行，只读可并行。","en":"The host may develop; at least one developer. Development runs sequentially; read-only work may run in parallel."},
  "Squads.roleDescription": {
    "zh": "职责{value1}",
    "en": "Responsibilities{value1}"
  },
  "Squads.responsibilitiesExpertiseAndDeliveryRequirements": {
    "zh": "职责与交付要求",
    "en": "Responsibilities, expertise, and delivery requirements"
  },
  "Squads.breakDownWorkCoordinateDevelopmentAndReviewSummarize": {
    "zh": "分工、协调开发与审查，汇总验证并提交成果。",
    "en": "Break down work, coordinate development and review, summarize verification, and submit results."
  },
  "Squads.development": {
    "zh": "开发",
    "en": "Development"
  },
  "Squads.implementFeaturesAndRunRelevantChecksAndTests": {
    "zh": "实现功能，运行检查与测试。",
    "en": "Implement features and run relevant checks and tests."
  },
  "Squads.reviewCorrectnessEdgeCasesAndCodeQualityReport": {
    "zh": "检查正确性、边界与代码质量，反馈问题。",
    "en": "Review correctness, edge cases, and code quality; report findings."
  },
  "Squads.checkSquadConfiguration": {
    "zh": "请检查团队配置",
    "en": "Check team configuration"
  },
  "Squads.squadName": {
    "zh": "团队名称{value1}",
    "en": "Team name{value1}"
  },
  "Squads.forExampleWebsiteTeam": {
    "zh": "例如：网站团队",
    "en": "For example: Website team"
  },
  "Squads.shortDescription": {
    "zh": "简介（选填）{value1}",
    "en": "Short description{value1}"
  },
  "Squads.whatThisSquadDoesShownInTheSquad": {
    "zh": "团队用途",
    "en": "What this team does; shown in the team list"
  },
  "Squads.addMember": {
    "zh": "添加成员",
    "en": "Add member"
  },
  "Squads.optional": {
    "zh": "（可选）",
    "en": "(Optional)"
  },
  "Squads.assignmentRulesCollaborationAndAcceptanceCriteriaReadBy": {
    "zh": "分工、协作与验收要求。",
    "en": "Assignment rules, collaboration, and acceptance criteria; read by the team lead whenever it takes a task"
  },
  "Squads.createSquad": {
    "zh": "创建团队",
    "en": "Create team"
  },
  "Squads.edit_1926": {
    "zh": "配置团队「{value1}」",
    "en": "Configure team “{value1}”"
  },
  "Squads.backToSquadList": {
    "zh": "返回团队列表",
    "en": "Back to team list"
  },
  "Squads.newDevelopmentSquad": {
    "zh": "新建团队",
    "en": "New team"
  },
  "Squads.newSquad_1931": {
    "zh": "{value1}新建团队",
    "en": "{value1}New team"
  },
  "StatusBar.connectingToAntumiCoreReconnectsAutomaticallyAfterDisconnection": {
    "zh": "正在连接 Curia core，断开后会自动重连",
    "en": "Connecting to Curia core; reconnects automatically after disconnection"
  },
  "StatusBar.noRunningAntumiCoreFoundStartPnpmDev": {
    "zh": "没有找到正在运行的 Curia core，先启动 pnpm dev:core",
    "en": "No running Curia core found. Start pnpm dev:core first"
  },
  "StatusBar.help": {
    "zh": "帮助",
    "en": "Help"
  },
  "StatusBar.settings": {
    "zh": "设置",
    "en": "Settings"
  },
  "StatusBar.manageDevelopmentServicePorts": {
    "zh": "管理开发服务端口",
    "en": "Manage development service ports"
  },
  "StatusBar.agentsWorking": {
    "zh": "{value1} 个 Agent 工作中",
    "en": "{value1} Agents working"
  },
  "StatusBar.schedulesPending": {
    "zh": "{value1} 个预约等着运行",
    "en": "{value1} {value1, plural, one {schedule} other {schedules}} pending"
  },
  "StatusBar.keepingAwake": {
    "zh": "正在保持唤醒{value1}",
    "en": "Keeping awake{value1}"
  },
  "StatusBar.keepAwake": {
    "zh": "保持唤醒：{value1}",
    "en": "Keep awake: {value1}"
  },
  "StatusBar.manageAntumiWorktrees": {
    "zh": "管理 Curia 建的 worktree",
    "en": "Manage Curia worktrees"
  },
  "StatusBar.worktrees": {
    "zh": "{count} 个 worktree{value2}",
    "en": "{count} {count, plural, one {worktree} other {worktrees}}{value2}"
  },
  "StatusBar.cleanable": {
    "zh": "· {cleanable} 个可清理",
    "en": "· {cleanable} cleanable"
  },
  "StatusIcon.waitingForTasksToFinish": {
    "zh": "等待 {waiting} 个任务完成",
    "en": "Waiting for {waiting} {waiting, plural, one {task} other {tasks}} to finish"
  },
  "TaskActions.waitingFor": {
    "zh": "等待{value1}",
    "en": "Waiting for {value1}"
  },
  "TaskActions.acceptReview": {
    "zh": "验收通过",
    "en": "Accept review"
  },
  "TaskActions.accept": {
    "zh": "接受",
    "en": "Accept"
  },
  "TaskActions.markDone": {
    "zh": "标记完成",
    "en": "Mark done"
  },
  "TaskActions.cannotYet": {
    "zh": "还不能{label}：{reason}",
    "en": "Cannot {label} yet: {reason}"
  },
  "TaskActions.cannotYet_1957": {
    "zh": "还不能{label}",
    "en": "Cannot {label} yet"
  },
  "TaskActions.viewPlanning": {
    "zh": "查看规划",
    "en": "View planning"
  },
  "TaskActions.startExecution": {
    "zh": "开始执行",
    "en": "Start execution"
  },
  "TaskActions.answer": {
    "zh": "回答",
    "en": "Answer"
  },
  "TaskActions.submitForReview": {
    "zh": "提交验收",
    "en": "Submit for review"
  },
  "TaskActions.deleteTaskExistingWorktreesAreKept": {
    "zh": "删除任务「{value1}」？{value2}聊天记录及委派出去的会话会一并删除；已有的 worktree 会保留。",
    "en": "Delete task “{value1}”? {value2}Its chat history and delegated conversations will be deleted; existing worktrees are kept."
  },
  "TaskActions.theRunningAgentWillBeStopped": {
    "zh": "正在运行的 agent 会被停止，",
    "en": "The running Agent will be stopped; "
  },
  "TaskActions.agentWillStop": {
    "zh": "Agent 会停下，",
    "en": "Agent will stop; "
  },
  "TaskActions.cancelTaskChatHistoryAndWorktreesAreKept": {
    "zh": "取消任务「{value1}」？{stops}保留聊天记录和 worktree，可重新打开。",
    "en": "Cancel task “{value1}”? {stops}Chat history and worktrees are kept. You can reopen it later."
  },
  "TaskActions.reopen": {
    "zh": "重新打开",
    "en": "Reopen"
  },
  "TaskActions.cancelTask": {
    "zh": "取消任务",
    "en": "Cancel task"
  },
  "TaskActions.redo": {
    "zh": "重做",
    "en": "Redo"
  },
  "TaskActions.redoFromScratchSaveThisAttemptSChanges": {
    "zh": "重做：改动另存分支，从头开始。",
    "en": "Redo from scratch; save this attempt's changes on another branch"
  },
  "TaskActions.discardThisResultAndCreateASuccessorTask": {
    "zh": "重做：放弃结果，创建后续任务。",
    "en": "Discard this result and create a successor task"
  },
  "TaskActions.redoTask": {
    "zh": "重做任务",
    "en": "Redo task"
  },
  "TaskActions.redoFromScratch": {
    "zh": "从头重做",
    "en": "Redo from scratch"
  },
  "TaskActions.agentStopsThisAttemptSChangesIncludingUncommitted": {
    "zh": "停止 Agent，将全部改动另存到分支 {value1}（含未提交改动）。任务分支重置，状态回到未执行；保留聊天记录，下次会提供重做原因和旧分支。",
    "en": "Agent stops. This attempt's changes, including uncommitted edits, are saved on branch {value1}. The task branch starts over and returns to Pending. Chat history is kept; next time Agent starts fresh with the reason and previous branch."
  },
  "TaskActions.createATaskInheritingTheTitleDetailsProjects": {
    "zh": "创建继承标题、详情、项目和依赖的新任务，从干净分支开始。保留原 worktree，下游任务改为依赖新任务。",
    "en": "Create a task inheriting the title, details, projects, and dependencies, starting on a clean branch. This worktree is kept, and dependent tasks are updated to depend on the new task."
  },
  "TaskActions.whyRedoOptionalSharedWithTheNextAgent": {
    "zh": "重做原因（选填，供下次执行）",
    "en": "Why redo? (Optional; shared with the next Agent)"
  },
  "TaskActions.back": {
    "zh": "返回",
    "en": "Back"
  },
  "TaskActions.redoing": {
    "zh": "正在重做…",
    "en": "Redoing…"
  },
  "TaskActions.planningViewConversation": {
    "zh": "{value1}规划中，查看对话",
    "en": "{value1}Planning; view conversation"
  },
  "TaskActions.planningViewConversation_1979": {
    "zh": "规划中，查看对话",
    "en": "Planning; view conversation"
  },
  "TaskActions.startAnalysis": {
    "zh": "开始分析",
    "en": "Start analysis"
  },
  "TaskActions.executeDirectly": {
    "zh": "直接执行",
    "en": "Execute directly"
  },
  "TaskActions.chooseHowToStart": {
    "zh": "选择怎么开始",
    "en": "Choose how to start"
  },
  "TaskActions.howToStart": {
    "zh": "怎么开始",
    "en": "How to start"
  },
  "TaskActions.dependenciesAreUnfinishedOnlyPlanningIsAvailableNow": {
    "zh": "依赖未完成，当前仅可计划。",
    "en": "Dependencies are unfinished. Only planning is available now."
  },
  "TaskActions.planFirst": {
    "zh": "先规划",
    "en": "Plan first"
  },
  "TaskActions.thisTaskSWorktrees": {
    "zh": "本任务的 {value1} 个 worktree",
    "en": "This task's {value1} {value1, plural, one {worktree} other {worktrees}}"
  },
  "TaskActions.thisTaskSWorktree": {
    "zh": "这个任务的 worktree",
    "en": "This task's worktree"
  },
  "TaskActions.copyTaskId": {
    "zh": "{value1}复制任务 id{value2}",
    "en": "{value1}Copy task ID{value2}"
  },
  "TaskActions.cleanWorktree": {
    "zh": "{value1}清理 worktree{value2}",
    "en": "{value1}Clean worktree{value2}"
  },
  "TaskActions.branchKept": {
    "zh": "分支保留",
    "en": "Branch kept"
  },
  "TaskActions.deleteTask": {
    "zh": "{value1}删除任务",
    "en": "{value1}Delete task"
  },
  "TaskActions.viewDetails": {
    "zh": "查看详情",
    "en": "View details"
  },
  "TaskActions.viewChat": {
    "zh": "查看聊天",
    "en": "View chat"
  },
  "TaskActions.status": {
    "zh": "状态",
    "en": "Status"
  },
  "TaskActions.actionsForTask": {
    "zh": "任务「{value1}」的操作",
    "en": "Actions for task “{value1}”"
  },
  "TaskActions.copyTaskId_2008": {
    "zh": "复制任务 id",
    "en": "Copy task ID"
  },
  "TaskActions.cleanWorktree_2009": {
    "zh": "清理 worktree",
    "en": "Clean worktree"
  },
  "TaskActions.deleteTask_2010": {
    "zh": "删除任务",
    "en": "Delete task"
  },
  "TaskActivity.running": {
    "zh": "执行中",
    "en": "Running"
  },
  "TaskActivity.agentsRunning": {
    "zh": "{value1} 个 Agent 执行中",
    "en": "{value1} Agents running"
  },
  "TaskAlerts.waitingForYourReply": {
    "zh": "等你回复",
    "en": "Waiting for your reply"
  },
  "TaskAlerts.agentFinishedThisTurnAndAwaitsYourReply": {
    "zh": "Agent 这一轮做完了，等你回复或确认",
    "en": "Agent finished this turn and awaits your reply or approval"
  },
  "TaskAlerts.needsYourAttention": {
    "zh": "等你处理",
    "en": "Needs your input"
  },
  "TaskAlerts.automationStoppedAwaitsYou": {
    "zh": "自动处理停下了，看过原因后点「继续」",
    "en": "Automation stopped; check why, then choose Continue"
  },
  "TaskAlerts.unattributedReplyAwaitsYou": {
    "zh": "事项上有新回复，但看不出是谁写的，需要你在「评论更新」里交给 Agent",
    "en": "A reply on the issue cannot be attributed; send it to the Agent from source updates"
  },
  "TaskAlerts.awaitingIssueReply": {
    "zh": "等回复",
    "en": "Awaiting a reply"
  },
  "TaskAlerts.askedOnIssueAwaitsReply": {
    "zh": "已在事项上提问，等对方回复",
    "en": "Asked on the issue; waiting for a reply"
  },
  "TaskBoard.backToTaskBoardEsc": {
    "zh": "回到任务看板 Esc",
    "en": "Back to task board Esc"
  },
  "TaskBoard.allTasks": {"zh": "全部任务", "en": "All tasks"},
  "TaskBoard.listView": {"zh": "列表", "en": "List"},
  "TaskBoard.boardView": {"zh": "看板", "en": "Board"},
  "TaskBoard.noTasks": {"zh": "暂无任务", "en": "No tasks yet"},
  "TaskBoard.filterSort": {"zh": "筛选与排序", "en": "Filter and sort"},
  "TaskBoard.showCancelled": {"zh": "显示已取消", "en": "Show cancelled"},
  "TaskBoard.byRecentActivity": {
    "zh": "按最近活动",
    "en": "By recent activity"
  },
  "TaskBoard.byCreationTime": {
    "zh": "按创建时间",
    "en": "By creation time"
  },
  "TaskBoard.byTitle": {
    "zh": "按标题",
    "en": "By title"
  },
  "TaskBoard.titleSourceKeyOrTaskId": {
    "zh": "搜索任务",
    "en": "Search tasks"
  },
  "TaskBoard.showEarlier": {
    "zh": "显示更早的 {hidden} 个",
    "en": "Show {hidden} earlier"
  },
  "TaskBoard.planSaved": {
    "zh": "计划已保存",
    "en": "Plan saved"
  },
  "TaskBoard.sourceInvestigation": {"zh": "事项分析", "en": "Issue analysis"},
  "TaskBoard.planning": {
    "zh": "规划中",
    "en": "Planning"
  },
  "TaskBoard.waitingForDependencies": {
    "zh": "等待依赖",
    "en": "Waiting for dependencies"
  },
  "TaskBoard.dependencies": {
    "zh": "，依赖：{titles}",
    "en": ", depends on: {titles}"
  },
  "TaskDetail.autoRun": {
    "zh": "自动执行",
    "en": "Auto-run"
  },
  "TaskDetail.autoRunHint": {
    "zh": "全部依赖完成后，自动开始此任务。",
    "en": "Start this task automatically once all dependencies are complete."
  },
  "TaskDetail.autoRunNeedsDependencies": {
    "zh": "添加依赖后可开启自动执行。",
    "en": "Add a dependency to enable auto-run."
  },
  "TaskDetail.autoRunUnsupportedAgent": {
    "zh": "此 Agent 暂不支持自动执行。",
    "en": "This Agent does not support unattended execution."
  },
  "TaskDetail.autoRunCancelled": {
    "zh": "自动执行已关闭",
    "en": "Auto-run turned off"
  },
  "schedules.executeAfterDependencies": {
    "zh": "依赖完成后自动执行",
    "en": "Run automatically after dependencies complete"
  },
  "TaskBoard.cannotYet": {
    "zh": "还不能{value1}：{value2}",
    "en": "Cannot {value1} yet: {value2}"
  },
  "TaskBoard.filterByProject": {
    "zh": "按项目筛选",
    "en": "Filter by project"
  },
  "TaskBoard.allProjects": {
    "zh": "全部项目",
    "en": "All projects"
  },
  "TaskBoard.filterByAgent": {
    "zh": "按 Agent 筛选",
    "en": "Filter by Agent"
  },
  "TaskBoard.allAgents": {
    "zh": "全部 Agent",
    "en": "All Agents"
  },
  "TaskChat.assignedToDevelopmentSquad": {
    "zh": "已交给团队执行",
    "en": "Assigned to team"
  },
  "TaskChat.savedExecuteAfterDependenciesFinish": {
    "zh": "已保存，依赖完成后执行",
    "en": "Saved; execute after dependencies finish"
  },
  "TaskChat.uncommittedTaskWorktreeChangesClickToViewIn": {
    "zh": "worktree 中未提交的改动，点击查看",
    "en": "Uncommitted task worktree changes; click to view in inspector"
  },
  "TaskChat.chat": {
    "zh": "{value1} 的聊天",
    "en": "{value1} chat"
  },
  "TaskChat.leaderIsPlanning": {
    "zh": "主持人规划中",
    "en": "Team lead is planning"
  },
  "TaskChat.readOnlyPlanning": {
    "zh": "只读规划",
    "en": "Read-only planning"
  },
  "TaskChat.viewSquadInInspector": {
    "zh": "在检查器里看团队",
    "en": "View team in inspector"
  },
  "TaskChat.backToLeader": {
    "zh": "返回主持人",
    "en": "Back to team lead"
  },
  "TaskChat.loadingMemberConversation": {
    "zh": "正在读取成员会话…",
    "en": "Loading member conversation…"
  },
  "TaskChat.theLeaderCoordinatesMemberAssignmentsReturnToThe": {
    "zh": "由主持人协调分工。",
    "en": "The team lead coordinates assignments."
  },
  "TaskChat.startingSyncingCodeAndPreparingWorkspaceThisMay": {
    "zh": "正在准备工作区…",
    "en": "Preparing workspace…"
  },
  "TaskChat.loadingChatHistory": {
    "zh": "正在读取聊天记录…",
    "en": "Loading chat history…"
  },
  "TaskDetail.saved": {
    "zh": "已保存",
    "en": "Saved"
  },
  "TaskDetail.saveFailedRetriesAutomaticallyAfterCoreReconnects": {
    "zh": "保存失败，重连后自动重试。",
    "en": "Save failed; retries automatically after core reconnects"
  },
  "TaskDetail.cancelled": {
    "zh": "已取消{value1}。{value2}",
    "en": "Cancelled{value1}.{value2}"
  },
  "TaskDetail.continuedByThisWorktreeRemainsOnDisk": {
    "zh": "由{value1}继续，原 worktree 保留。",
    "en": "Continued by {value1}; this worktree remains on disk."
  },
  "TaskDetail.redoneTimes": {
    "zh": "已重做 {value1} 次{value2}。{value3}",
    "en": "Redone {value1} {value1, plural, one {time} other {times}}{value2}.{value3}"
  },
  "TaskDetail.lastReason": {
    "zh": "，上次的原因：{value1}",
    "en": "; last reason: {value1}"
  },
  "TaskDetail.previousChangesAreOnBranch": {
    "zh": "之前的改动在分支 {value1}。",
    "en": "Previous changes are on branch {value1}."
  },
  "TaskDetail.redoneFromAbandoned": {
    "zh": "重做自{value1}（已放弃{value2}）",
    "en": "Redone from {value1} (abandoned{value2})"
  },
  "TaskDetail.taskProperties": {
    "zh": "任务属性",
    "en": "Task properties"
  },
  "TaskDetail.dependencies": {
    "zh": "依赖",
    "en": "Dependencies"
  },
  "TaskDetail.dependents": {
    "zh": "被依赖",
    "en": "Dependents"
  },
  "TaskDetail.created": {
    "zh": "创建于 {value1}",
    "en": "Created {value1}"
  },
  "TaskDetail.goalContextAcceptanceCriteriaImportantFilesMarkdownSupported": {
    "zh": "目标、背景、验收要求及相关文件（Markdown，发给智能体）",
    "en": "Goal, context, acceptance criteria, important files… Markdown supported. Passed to Agent as the task prompt"
  },
  "TaskExecutorPicker.chooseLater": {
    "zh": "以后再选",
    "en": "Choose later"
  },
  "TaskExecutorPicker.recommendedSingleAgent": {
    "zh": "推荐 · 单 Agent",
    "en": "Recommended · Single Agent"
  },
  "TaskExecutorPicker.singleAgent": {
    "zh": "单 Agent",
    "en": "Single Agent"
  },
  "TaskExecutorPicker.developmentSquadMembers": {
    "zh": "团队 · {value1} 名成员{value2}",
    "en": "Team · {value1} {value1, plural, one {member} other {members}}{value2}"
  },
  "TaskExecutorPicker.archived": {
    "zh": " · 已归档",
    "en": " · Archived"
  },
  "TaskExecutorPicker.taskAssignee": {
    "zh": "任务执行者",
    "en": "Task assignee"
  },
  "TaskInspector.thisTaskHasNoWorktreeYetAgentChanges": {
    "zh": "没有可对比的 worktree（尚未执行或已清理）；有 worktree 时这里会显示改动。",
    "en": "No worktree to compare (not run yet, or already cleaned); changes appear here while one exists."
  },
  "TaskInspector.since": {
    "zh": "从 {value1} 起",
    "en": "Since {value1}"
  },
  "TaskInspector.changes": {
    "zh": "改动",
    "en": "Changes"
  },
  "TaskInspector.noChangesFromStartingPoint": {
    "zh": "和起点相比没有改动",
    "en": "No changes from starting point"
  },
  "TaskInspector.taskInspector": {
    "zh": "任务检查器",
    "en": "Task inspector"
  },
  "TaskLaunchDialog.startTask": {
    "zh": "开始任务",
    "en": "Start task"
  },
  "TaskLaunchDialog.mode": {
    "zh": "模式",
    "en": "Mode"
  },
  "TaskLaunchDialog.dependenciesAreUnfinishedOnlyPlanningIsAvailableNow": {
    "zh": "依赖任务尚未完成，现在只能规划。",
    "en": "Dependencies are unfinished. Only planning is available now."
  },
  "TaskLaunchDialog.planFirstThenExecuteAfterApproval": {
    "zh": "先制定计划，确认后执行。",
    "en": "Plan first, then execute after approval."
  },
  "TaskPlanCard.approvedPlan": {
    "zh": "已确认的计划",
    "en": "Approved plan"
  },
  "TaskPlanCard.savedPlan": {
    "zh": "已保存的计划",
    "en": "Saved plan"
  },
  "TaskPlanCard.sharedWithAgentWhenExecutionStarts": {
    "zh": " · 开始执行时交给 Agent",
    "en": " · Shared with Agent when execution starts"
  },
  "TaskPlanCard.chooseDevelopmentSquad": {
    "zh": "选择团队",
    "en": "Choose team"
  },
  "TaskStarts.chooseStartingPoint": {
    "zh": "选择起点",
    "en": "Choose starting point"
  },
  "TaskStarts.default": {
    "zh": "默认：{value1}",
    "en": "Default: {value1}"
  },
  "TaskStarts.projectSCurrentBranch": {
    "zh": "项目当前的分支：{value1}",
    "en": "Project's current branch: {value1}"
  },
  "TaskStarts.useWhicheverBranchIsCheckedOutInThis": {
    "zh": "你在这个项目里检出的是哪个就用哪个",
    "en": "Use whichever branch is checked out in this project"
  },
  "TaskStarts.task": {
    "zh": "任务「{value1}」",
    "en": "Task “{value1}”"
  },
  "TaskStarts.localAndRemoteBranchesRemoteBranchesAreFetched": {
    "zh": "本地和远端的分支；选远端分支时，开始前先拉取最新的",
    "en": "Local and remote branches; remote branches are fetched before starting"
  },
  "TaskStarts.startingPointFor": {
    "zh": "{value1} 的起点：{value2}",
    "en": "Starting point for {value1}: {value2}"
  },
  "TaskStarts.whereToBranchTheTaskFor": {
    "zh": "{value1} 的任务分支从哪里拉出",
    "en": "Where to branch the task for {value1}"
  },
  "TaskStarts.dependencyTaskChangesAreNotIncluded": {
    "zh": "不会带上依赖任务的改动",
    "en": "Dependency task changes are not included"
  },
  "TaskStarts.reference": {
    "zh": "只读参考",
    "en": "Reference only"
  },
  "TaskStarts.referenceDescription": {
    "zh": "不建 worktree，Agent 只读不改",
    "en": "No worktree; the agent reads it and changes nothing"
  },
  "TaskStarts.needsReference": {
    "zh": "需设为只读参考",
    "en": "Set as reference"
  },
  "TaskStarts.aFolderThatIsNoGitRepository": {
    "zh": "多项目任务里，非 Git 文件夹只能作为只读参考",
    "en": "In a task with several projects, a folder outside Git can only be a reference"
  },
  "OtherProjectsHint.summary": {
    "zh": "{value1} 只能用命令访问附加项目",
    "en": "{value1} reaches other projects only through commands"
  },
  "OtherProjectsHint.detail": {
    "zh": "{value1} 的文件工具只能读写主项目。附加项目和只读参考项目要靠运行命令访问，多数模式下每条命令都要你批准。",
    "en": "{value1}'s file tools reach only the primary project. It gets at other projects, reference ones included, by running commands, which most modes ask you to approve."
  },
  "TaskStarts.startingPoint": {
    "zh": "起点",
    "en": "Starting point"
  },
  "TerminalCommandsMenu.insertIntoCommandLineWithoutPressingEnter": {
    "zh": "{value1}\n只填到命令行，不按回车",
    "en": "{value1}\nInsert into command line without pressing Enter"
  },
  "TerminalCommandsMenu.insert": {
    "zh": "插入",
    "en": "Insert"
  },
  "TerminalCommandsMenu.edit": {
    "zh": "编辑 {title}",
    "en": "Edit {title}"
  },
  "TerminalCommandsMenu.confirmDeletionOf": {
    "zh": "确认删除 {title}",
    "en": "Confirm deletion of {title}"
  },
  "TerminalCommandsMenu.delete": {
    "zh": "删除 {title}",
    "en": "Delete {title}"
  },
  "TerminalCommandsMenu.clickAgainToDelete": {
    "zh": "再点一次删除",
    "en": "Click again to delete"
  },
  "TerminalCommandsMenu.editSavedCommand": {
    "zh": "编辑常用命令",
    "en": "Edit saved command"
  },
  "TerminalCommandsMenu.addSavedCommand": {
    "zh": "添加常用命令",
    "en": "Add saved command"
  },
  "TerminalCommandsMenu.commandEGPnpmDevCore": {
    "zh": "命令，如 pnpm dev:core",
    "en": "Command, e.g. pnpm dev:core"
  },
  "TerminalCommandsMenu.nameOptionalEGStartCore": {
    "zh": "名称（可选），如「启动 core」",
    "en": "Name (optional), e.g. “Start core”"
  },
  "TerminalCommandsMenu.runDirectly": {
    "zh": "直接执行{value1}",
    "en": "Run directly{value1}"
  },
  "TerminalCommandsMenu.clickToRun": {
    "zh": "：点一下就运行",
    "en": ": click to run"
  },
  "TerminalCommandsMenu.insertIntoCommandLineEditBeforePressingEnter": {
    "zh": "：只填到命令行，按回车前还能改",
    "en": ": insert into command line; edit before pressing Enter"
  },
  "TerminalCommandsMenu.showInTerminals": {
    "zh": "在哪些终端里显示",
    "en": "Show in terminals"
  },
  "TerminalCommandsMenu.allTerminals": {
    "zh": "所有终端",
    "en": "All terminals"
  },
  "TerminalCommandsMenu.only": {
    "zh": "仅 {value1}",
    "en": "Only {value1}"
  },
  "TerminalCommandsMenu.currentProject": {
    "zh": "当前项目",
    "en": "Current project"
  },
  "TerminalCommandsMenu.terminalIsNotConnectedYetTryAgainShortly": {
    "zh": "终端还没连上，稍后再试",
    "en": "Terminal is not connected yet. Try again shortly"
  },
  "TerminalCommandsMenu.terminalHasEnded": {
    "zh": "命令已结束，不能再输入。切换到仍运行的终端，或在对话里重新运行。",
    "en": "This command has ended and accepts no input. Switch to a running terminal or run it again from the chat."
  },
  "TerminalCommandsMenu.savedCommands": {
    "zh": "常用命令",
    "en": "Saved commands"
  },
  "TerminalCommandsMenu.searchSavedCommands": {
    "zh": "搜索常用命令",
    "en": "Search saved commands"
  },
  "TerminalCommandsMenu.noMatchingCommands": {
    "zh": "没有匹配的命令",
    "en": "No matching commands"
  },
  "TerminalCommandsMenu.noSavedCommandsAvailableForThisTerminal": {
    "zh": "这个终端还没有可用的常用命令",
    "en": "No saved commands available for this terminal"
  },
  "TerminalCommandsMenu.addSavedCommand_2121": {
    "zh": "{value1}添加常用命令{value2}",
    "en": "{value1}Add saved command{value2}"
  },
  "TerminalCommandsMenu.selectedTerminalTextIsFilledInAutomatically": {
    "zh": "选中终端里的文字可直接带入",
    "en": "Selected terminal text is filled in automatically"
  },
  "TerminalPanel.noOpenTerminals": {
    "zh": "没有打开的终端。点上方 + 新建一个。",
    "en": "No open terminals. Use + above to start one."
  },
  "TerminalPanel.quotedIn": {
    "zh": "已引用到「{title}」",
    "en": "Quoted in “{title}”"
  },
  "TerminalPanel.quotedInComposer": {
    "zh": "已引用到输入框",
    "en": "Quoted in composer"
  },
  "TerminalPanel.quoteInChat": {
    "zh": "{value1}引用到对话",
    "en": "{value1}Quote in chat"
  },
  "TerminalPanel.quoteInComposer": {
    "zh": "引用到「{title}」的输入框",
    "en": "Quote in “{title}” composer"
  },
  "TerminalPanel.quoteInChatComposer": {
    "zh": "引用到对话的输入框",
    "en": "Quote in chat composer"
  },
  "TerminalPanel.openAConversationBeforeQuoting": {
    "zh": "先打开一个会话，再引用",
    "en": "Open a conversation before quoting"
  },
  "TerminalPanel.ended": {
    "zh": "\n已结束{value1}",
    "en": "\nEnded{value1}"
  },
  "TerminalPanel.exitCode": {
    "zh": "，退出码 {value1}",
    "en": ", exit code {value1}"
  },
  "TerminalPanel.agentRun": {
    "zh": "{value1} 的 Agent 运行：",
    "en": "{value1} Agent run:"
  },
  "TerminalPanel.closeTerminal": {
    "zh": "关闭终端 {value1}",
    "en": "Close terminal {value1}"
  },
  "TerminalPanel.commandStillRunningClose": {
    "zh": "「{value1}」仍在运行，关闭会结束这个命令。",
    "en": "“{value1}” is still running. Closing ends this command."
  },
  "TerminalPanel.endAndClose": {
    "zh": "结束并关闭",
    "en": "End and close"
  },
  "TerminalPanel.commandEnded": {
    "zh": "命令已结束。输出仍可选择和复制。",
    "en": "Command ended. Output can still be selected and copied."
  },
  "TerminalPanel.commandEndedWithCode": {
    "zh": "命令已结束，退出码 {value1}。输出仍可选择和复制。",
    "en": "Command ended with exit code {value1}. Output can still be selected and copied."
  },
  "TerminalPanel.closeEndThisTerminal": {
    "zh": "关闭：结束这个终端",
    "en": "Close: end this terminal"
  },
  "TerminalPanel.newTerminal": {
    "zh": "新建终端",
    "en": "New terminal"
  },
  "TerminalPanel.hideTerminal": {
    "zh": "隐藏终端",
    "en": "Hide terminal"
  },
  "TerminalPanel.hideTerminalKeepsRunning": {
    "zh": "隐藏（终端继续运行）",
    "en": "Hide (terminal keeps running)"
  },
  "TodoPanel.needsYou": {
    "zh": "需要你",
    "en": "Needs you"
  },
  "TodoPanel.agentCanDo": {
    "zh": "Agent 可做",
    "en": "Agent can do"
  },
  "TodoPanel.incompleteGroups": {
    "zh": "{left} 项未完成 · {value2} 组",
    "en": "{left} incomplete · {value2} {value2, plural, one {group} other {groups}}"
  },
  "TodoPanel.add": {
    "zh": "＋ 添加",
    "en": "＋ Add"
  },
  "TodoPanel.noToDosYetWhenAgentListsThings": {
    "zh": "还没有待办。Agent 列出要你之后处理的事时会显示在这里，也可自己添加。",
    "en": "No to-dos yet. Items an agent lists for you to handle later appear here; you can add your own."
  },
  "TodoPanel.completedGroups": {
    "zh": "已完成 {value1} 组",
    "en": "{value1} completed groups"
  },
  "TodoPanel.deleteToDoGroup": {
    "zh": "删除「{value1}」这一组待办？",
    "en": "Delete to-do group “{value1}”?"
  },
  "TodoPanel.markAllOfIncomplete": {
    "zh": "把「{value1}」整组改回未完成",
    "en": "Mark all of “{value1}” incomplete"
  },
  "TodoPanel.markAllOfComplete": {
    "zh": "把「{value1}」整组标成完成",
    "en": "Mark all of “{value1}” complete"
  },
  "TodoPanel.groupTitle": {
    "zh": "这一组的标题",
    "en": "Group title"
  },
  "TodoPanel.clickToEditTitle": {
    "zh": "点击修改标题",
    "en": "Click to edit title"
  },
  "TodoPanel.addItem": {
    "zh": "添加一项",
    "en": "Add item"
  },
  "TodoPanel.deleteGroup": {
    "zh": "删除这一组",
    "en": "Delete group"
  },
  "TodoPanel.newItem": {
    "zh": "新的一项",
    "en": "New item"
  },
  "TodoPanel.markIncomplete": {
    "zh": "改回未完成",
    "en": "Mark incomplete"
  },
  "TodoPanel.markComplete": {
    "zh": "标成完成",
    "en": "Mark complete"
  },
  "TodoPanel.thisItem": {
    "zh": "这一项",
    "en": "This item"
  },
  "TodoPanel.assignToAgentPutInComposerForIt": {
    "zh": "交给 Agent：放进输入框，让它去做",
    "en": "Assign to Agent: put in composer for it to handle"
  },
  "TodoPanel.titleEGBeforeRelease": {
    "zh": "标题，如「上线前」",
    "en": "Title, e.g. “Before release”"
  },
  "TodoPanel.items": {
    "zh": "每一项",
    "en": "Items"
  },
  "TodoPanel.oneItemPerLine": {
    "zh": "每行一项",
    "en": "One item per line"
  },
  "TranslateButton.translatedBy": {
    "zh": "由 {value1} 翻译",
    "en": "Translated by {value1}"
  },
  "TranslateButton.translatedByThisAgentSDefaultModel": {
    "zh": "由这个 Agent 的默认模型翻译",
    "en": "Translated by this Agent's default model"
  },
  "TranslateButton.viewTranslation": {
    "zh": "看译文（{by}）",
    "en": "View translation ({by})"
  },
  "TranslateButton.viewOriginalTranslationBy": {
    "zh": "看原文（这是{by}的译文）",
    "en": "View original (translation by {by})"
  },
  "TranslateButton.clickToRetry": {
    "zh": "{value1}，点击重试",
    "en": "{value1}; click to retry"
  },
  "TranslateButton.translateUsingThisAgentSSmallModel": {
    "zh": "用这个 Agent 的小模型翻译{what}",
    "en": "Translate {what} using this Agent's small model"
  },
  "TranslateButton.retryTranslation": {
    "zh": "重试翻译",
    "en": "Retry translation"
  },
  "UsageBar.signInCredentialsExpiredRunToRefresh": {
    "zh": "登录凭据已过期，运行一次 {value1} 即可刷新",
    "en": "Sign-in credentials expired. Run {value1} to refresh"
  },
  "UsageBar.failedToLoadRetriesAutomatically": {
    "zh": "读取失败，稍后自动重试",
    "en": "Failed to load; retries automatically"
  },
  "UsageBar.noExpirationDate": {
    "zh": "没有过期时间",
    "en": "No expiration date"
  },
  "UsageBar.expired": {
    "zh": "已过期",
    "en": "Expired"
  },
  "UsageBar.expiresLeft": {
    "zh": "{value1}月{value2}日 {time} 到期",
    "en": "Expires {value1}/{value2} {time}"
  },
  "UsageBar.usingResetCard": {
    "zh": "{value1}正在使用重置卡…",
    "en": "{value1}Using reset card…"
  },
  "UsageBar.confirmUse": {
    "zh": "确认使用",
    "en": "Confirm use"
  },
  "UsageBar.upgradeClaudeCodeToSeeAvailableResetCards": {
    "zh": "升级 Claude Code 后，这里会显示可用的重置卡",
    "en": "Upgrade Claude Code to see available reset cards here"
  },
  "UsageBar.resetCardsAvailable": {
    "zh": "重置卡 {value1} 张",
    "en": "{value1} reset cards"
  },
  "UsageBar.resetCards": {
    "zh": "重置卡",
    "en": "Reset cards"
  },
  "UsageBar.moreWithoutExpirationDates": {
    "zh": "另有 {unlisted} 张没有给出过期时间",
    "en": "{unlisted} more without expiration dates"
  },
  "UsageBar.useOneResetCard": {
    "zh": "使用一张重置卡",
    "en": "Use one reset card"
  },
  "UsageBar.upcomingSource": {
    "zh": "来源",
    "en": "Source"
  },
  "UsageBar.latestSource": {
    "zh": "来源",
    "en": "Source"
  },
  "UsageBar.basedOnAnnouncementsOnXUnofficialInformationData": {
    "zh": "据 X 上的公告，非官方消息。数据来自 {value1} 和 {value2}",
    "en": "Based on announcements on X; unofficial information. Data from {value1} and {value2}"
  },
  "UsageBar.dataSources": {
    "zh": "数据来源",
    "en": "Data sources"
  },
  "UsageBar.dataAsOf": {
    "zh": "（数据停留在 {value1}）",
    "en": "(Data as of {value1})"
  },
  "UsageBar.runsOutAt": {
    "zh": "预计 {value1} 用完",
    "en": "Runs out around {value1}"
  },
  "UsageBar.updatedAgo": {
    "zh": "{value1}前更新",
    "en": "Updated {value1} ago"
  },
  "UsageBar.usageQuota": {
    "zh": "{value1} 用量额度",
    "en": "{value1} usage quota"
  },
  "UsageBar.usedAndElapsed": {
    "zh": "已用 {used}%，时间已过 {elapsed}%",
    "en": "{used}% used, {elapsed}% of the window elapsed"
  },
  "UsageBar.aboutTheMeters": {
    "zh": "进度条说明",
    "en": "About the meters"
  },
  "UsageBar.meterHintUsed": {
    "zh": "填充是已用的额度，竖线是这个周期的时间已过多少。填充越过竖线，就是用得比时间快。",
    "en": "The fill is the quota used; the mark is how much of the window's time has passed. A fill past the mark means you are using it faster than time is passing."
  },
  "UsageBar.meterHintRemaining": {
    "zh": "填充是剩余的额度，竖线是这个周期还剩多少时间。填充短于竖线，就是用得比时间快。",
    "en": "The fill is the quota left; the mark is how much of the window's time is left. A fill short of the mark means you are using it faster than time is passing."
  },
  "UsageBar.refreshing": {
    "zh": "刷新中…",
    "en": "Refreshing…"
  },
  "UsageBar.refreshNow": {
    "zh": "刷新",
    "en": "Refresh"
  },
  "UsageBar.resetCards_2190": {
    "zh": "重置卡 {value1}",
    "en": "Reset cards {value1}"
  },
  "UsageBar.resetInShort": { "zh": "{value1}后重置", "en": "Resets in {value1}" },
  "UsageBar.creditManual": { "zh": "重置卡需手动使用", "en": "Reset cards require manual use" },
  "UsageBar.resettingSoon": {
    "zh": "即将重置",
    "en": "Resetting soon"
  },
  "UsageBar.quotaAdviceAvailable": {
    "zh": "有额度建议",
    "en": "Quota advice available"
  },
  "UsageBar.agentUsageQuota": {
    "zh": "Agent 用量额度",
    "en": "Agent usage quota"
  },
  "UsageBar.loadingUsageQuota": {
    "zh": "正在读取用量额度…",
    "en": "Loading usage quota…"
  },
  "UsageBar.noSignInDetectedForUsageQuotaAppears": {
    "zh": "未检测到 {value1} 的登录，登录后这里会显示用量额度",
    "en": "No sign-in detected for {value1}. Usage quota appears after signing in"
  },
  "UtilityPanelDock.resizeAnd": {
    "zh": "调整{value1}和{value2}高度",
    "en": "Resize {value1} and {value2}"
  },
  "UtilityPanelDock.uses": {
    "zh": "{value1}占 {value2}%",
    "en": "{value1} uses {value2}%"
  },
  "UtilityPanelDock.usesPixels": {
    "zh": "{value1}宽 {value2} 像素",
    "en": "{value1} is {value2}px wide"
  },
  "UtilityPanelDock.andToolbar": {
    "zh": "{value1}与{value2}工具栏",
    "en": "{value1} and {value2} toolbar"
  },
  "UtilityPanelDock.panel": {
    "zh": "{value1}栏",
    "en": "{value1} panel"
  },
  "UtilityPanelDock.toolbar": {
    "zh": "工具栏",
    "en": "Toolbar"
  },
  "UtilityPanelDock.dragHandle": {
    "zh": "向上拖动最大化 {value1}，向下拖动关闭",
    "en": "Drag up to maximize {value1}, or drag down to close it"
  },
  "UtilityPanelDock.dragHandleMaximized": {
    "zh": "向下拖动退出全屏，继续下拉关闭 {value1}",
    "en": "Drag down to exit full screen, or keep pulling to close {value1}"
  },
  "UtilityPanelDock.releaseToClose": {
    "zh": "松手关闭 {value1}",
    "en": "Release to close {value1}"
  },
  "UtilityPanelDock.releaseToCloseAll": {
    "zh": "松手关闭全部面板",
    "en": "Release to close all panels"
  },
  "UtilityPanelDock.releaseToMaximize": {
    "zh": "松手最大化 {value1}",
    "en": "Release to maximize {value1}"
  },
  "UtilityPanelDock.releaseToRestore": {
    "zh": "松手退出全屏",
    "en": "Release to exit full screen"
  },
  "UtilityPanelDock.keepPullingToClose": {
    "zh": "继续下拉关闭 {value1}",
    "en": "Keep pulling to close {value1}"
  },
  "WireLogView.failedToStart": {
    "zh": "没能启动",
    "en": "Failed to start"
  },
  "WireLogView.running": {
    "zh": "（运行中）",
    "en": "(Running)"
  },
  "WireLogView.truncated": {
    "zh": "已截断 · ",
    "en": "Truncated · "
  },
  "WireLogView.streamDeltas": {
    "zh": "流式增量",
    "en": "Stream deltas"
  },
  "WireLogView.incrementalStreamedTextCombined": {
    "zh": "一段段流出来的增量，已合在一起",
    "en": "Incremental streamed text, combined"
  },
  "WireLogView.copyCombinedText": {
    "zh": "复制合起来的文字",
    "en": "Copy combined text"
  },
  "WireLogView.entriesTo": {
    "zh": "{value1} 条，{value2} 到 {value3}",
    "en": "{value1} {value1, plural, one {entry} other {entries}}, {value2} to {value3}"
  },
  "WireLogView.loadingRawData": {
    "zh": "正在读取原始数据…",
    "en": "Loading raw data…"
  },
  "WireLogView.noRawDataForThisConversationYetWhen": {
    "zh": "这个会话还没有原始数据。打开记录后，Agent 收发的每一行都会记下来。",
    "en": "No raw data yet. Once recording is on, every line the agent sends or receives is logged."
  },
  "WireLogView.agentStage": {
    "zh": "Agent 的哪一段",
    "en": "Agent stage"
  },
  "WireLogView.latestStage": {
    "zh": "最新一段",
    "en": "Latest stage"
  },
  "WireLogView.searchRawData": {
    "zh": "搜索原始数据",
    "en": "Search raw data"
  },
  "WireLogView.streamDeltas_2215": {
    "zh": "流式增量 {streamCount}",
    "en": "Stream deltas {streamCount}"
  },
  "WireLogView.claudeStreamEventKeepAliveAndCodexDelta": {
    "zh": "Claude 的 stream_event、keep_alive 和 Codex 的 …/delta：一段段流出来的文字，数量很多。显示时连续的合成一行",
    "en": "Claude stream_event, keep_alive, and Codex …/delta: many small pieces of streamed text. Consecutive deltas are combined into one row"
  },
  "WireLogView.copyDisplayedLinesJsonl": {
    "zh": "复制显示的 {value1} 行（jsonl）",
    "en": "Copy {value1} displayed lines (jsonl)"
  },
  "WireLogView.showInFileManager": {
    "zh": "在文件管理器里显示",
    "en": "Show in file manager"
  },
  "WireLogView.loadEarlier": {
    "zh": "读取更早的",
    "en": "Load earlier"
  },
  "WireLogView.noLinesContain": {
    "zh": "没有包含「{value1}」的行",
    "en": "No lines contain “{value1}”"
  },
  "WireLogView.onlyStreamDeltasEnableStreamDeltasAboveTo": {
    "zh": "只有流式增量，打开上面的「流式增量」查看",
    "en": "Only stream deltas; enable “Stream deltas” above to view"
  },
  "WireLogView.sentToAgentAgentOutputStderrCombinedStream": {
    "zh": "→ 发给 Agent　← Agent 输出　! stderr　≋ 合在一起的流式增量。点一行展开。",
    "en": "→ Sent to Agent　← Agent output　! stderr　≋ Combined stream deltas. Click a row to expand."
  },
  "WorkingSummary.membersWorking": {
    "zh": "{value1} 人工作中",
    "en": "{value1} {value1, plural, one {member} other {members}} working"
  },
  "WorkingSummary.working": {
    "zh": "{value1} 工作中",
    "en": "{value1} working"
  },
  "WorktreeManager.cleanable": {
    "zh": "可以清理",
    "en": "Cleanable"
  },
  "WorktreeManager.taskCompletedOrCancelledWithNoUncommittedChanges": {
    "zh": "任务或委派已结束，或会话已归档，且没有未提交的改动",
    "en": "Task or delegation ended, or conversation archived, with no uncommitted changes"
  },
  "WorktreeManager.taskOrConversationNotFound": {
    "zh": "找不到任务或会话",
    "en": "Task or conversation not found"
  },
  "WorktreeManager.taskOrConversationDeletedWorktreeRemains": {
    "zh": "任务或会话删了，worktree 还在",
    "en": "Task or conversation deleted; worktree remains"
  },
  "WorktreeManager.needsYourAttention": {
    "zh": "需要你处理",
    "en": "Needs your attention"
  },
  "WorktreeManager.cleanupWouldLoseWorkCommitMoveOrDiscard": {
    "zh": "暂时不能清理：可能丢改动，或被占用、锁定、无法读取；请按行内状态处理。",
    "en": "Not cleanable yet: cleanup may lose changes, or the worktree is busy, locked, or unreadable. Follow each row's state."
  },
  "WorktreeManager.taskUnfinishedOrConversationStillExistsShowingDisk": {
    "zh": "任务还没完成或会话还在，只看占用",
    "en": "Task unfinished or conversation still exists; showing disk usage only"
  },
  "WorktreeManager.branchesAndCommitsAreKeptWorktreesAreRecreated": {
    "zh": "保留分支和提交。任务再次修改文件时会重建 worktree。忽略的文件（如 node_modules、.env）会被删除。",
    "en": "Branches and commits are kept. Worktrees are recreated if you continue the task. Ignored files such as node_modules and .env are deleted with the directory."
  },
  "WorktreeManager.clean": {
    "zh": "清理{subject}？\n\n{CLEAN_NOTE}",
    "en": "Clean {subject}?\n\n{CLEAN_NOTE}"
  },
  "WorktreeManager.worktreesWereNotCleaned": {
    "zh": "{value1} 个 worktree 未清理：{value2}",
    "en": "{value1} {value1, plural, one {worktree} other {worktrees}} were not cleaned: {value2}"
  },
  "WorktreeManager.clean_2235": {
    "zh": "清理 {value1}",
    "en": "Clean {value1}"
  },
  "WorktreeManager.taskOrConversationDeleted": {
    "zh": "任务或会话已删除",
    "en": "Task or conversation deleted"
  },
  "WorktreeManager.planningCheckout": {
    "zh": "规划副本",
    "en": "Planning checkout"
  },
  "WorktreeManager.noBranch": {
    "zh": "没有分支",
    "en": "No branch"
  },
  "WorktreeManager.delegation": {
    "zh": "委派",
    "en": "Delegation"
  },
  "WorktreeManager.delegationOf": {
    "zh": "{title} 的委派",
    "en": "Delegated from {title}"
  },
  "WorktreeManager.delegationParentDeleted": {
    "zh": "委派的主会话已删除",
    "en": "The delegating conversation was deleted"
  },
  "WorktreeManager.openParentConversation": {
    "zh": "打开主会话",
    "en": "Open main conversation"
  },
  "WorktreeManager.openConversation": {
    "zh": "打开会话",
    "en": "Open conversation"
  },
  "WorktreeManager.openInTerminal": {
    "zh": "在终端里打开",
    "en": "Open in terminal"
  },
  "WorktreeManager.worktrees": {
    "zh": " {value1} 个 worktree",
    "en": " {value1} {value1, plural, one {worktree} other {worktrees}}"
  },
  "WorktreeManager.totalUsedCleanable": {
    "zh": "共 {value1} 个 · 占用 {value2}{value3} · {value4} 个可以清理",
    "en": "{value1} total · {value2} used{value3} · {value4} cleanable"
  },
  "WorktreeManager.stillCalculating": {
    "zh": "（还在统计）",
    "en": "(Still calculating)"
  },
  "WorktreeManager.cleanupDeletesOnlyWorktreeDirectories": {
    "zh": "清理只删 worktree 目录。{CLEAN_NOTE}",
    "en": "Cleanup deletes only worktree directories.{CLEAN_NOTE}"
  },
  "WorktreeManager.cleanSelected": {
    "zh": "清理所选（{value1} 个）",
    "en": "Clean selected ({value1})"
  },
  "WorktreeManager.noAntumiWorktrees": {
    "zh": "没有 Curia 建的 worktree。",
    "en": "No Curia worktrees."
  },
  "chatSurface.uncommittedProjectChangesMayIncludeYourOwnClick": {
    "zh": "项目里还没提交的改动，也可能有你自己的；点开检查器看",
    "en": "Uncommitted project changes may include your own; click to view in inspector"
  },
  "markdownLivePreview.clickToOpen": {
    "zh": "{PRIMARY_KEY_LABEL}点击打开",
    "en": "{PRIMARY_KEY_LABEL}click to open"
  },
  "composerPlaceholder.answerTheRequestAboveFirst": {
    "zh": "请先处理待确认请求",
    "en": "Respond to the pending request first"
  },
  "composerPlaceholder.answerTheRequestAboveFirst_2252": {
    "zh": "先回答上面的请求，",
    "en": "Answer the request above first, "
  },
  "conversationState.justNow": {
    "zh": "刚刚",
    "en": "Just now"
  },
  "conversationState.minutesAgo": {
    "zh": "{minutes} 分钟前",
    "en": "{minutes} {minutes, plural, one {minute} other {minutes}} ago"
  },
  "conversationState.hoursAgo": {
    "zh": "{hours} 小时前",
    "en": "{hours} {hours, plural, one {hour} other {hours}} ago"
  },
  "conversationState.daysAgo": {
    "zh": "{days} 天前",
    "en": "{days} {days, plural, one {day} other {days}} ago"
  },
  "conversationState.fetchingIssue": {"zh": "拉取问题中", "en": "Fetching the issue"},
  "conversationState.fetchingImages": {"zh": "下载附件中", "en": "Downloading attachments"},
  "conversationState.agentStartsOnceTheIssueIsIn": {"zh": "问题拉取完后 Agent 会自动开始", "en": "The agent starts once the issue is in"},
  "conversationState.issueNotFetched": {"zh": "问题没拉取到", "en": "Issue not fetched"},
  "labels.theIssueIsStillBeingFetched": {"zh": "还在拉取问题，拉取完 Agent 会自动开始", "en": "The issue is still being fetched; the agent starts once it is in"},
  "labels.theIssueFetchWasCutOff": {"zh": "问题没拉取完就中断了，可以重试", "en": "Fetching the issue was cut off; try again"},
  "conversationState.starting": {
    "zh": "启动中",
    "en": "Starting"
  },
  "conversationState.preparingAgentYourMessageWillBeSentAfterward": {
    "zh": "准备 Agent，随后发送",
    "en": "Preparing Agent; your message will be sent afterward"
  },
  "conversationState.awaitingApproval": {
    "zh": "等待确认",
    "en": "Awaiting approval"
  },
  "conversationState.delegationNeedsInput": {
    "zh": "委派等你处理",
    "en": "Delegation needs your input"
  },
  "conversationState.agentHasAQuestionForYouAnswerIn": {
    "zh": "等待回答，请查看会话",
    "en": "Agent has a question for you. Answer in the conversation"
  },
  "conversationState.sendAMessageToContinue": {
    "zh": "发消息就会接着聊",
    "en": "Send a message to continue"
  },
  "coreStore.notConnectedToAntumiCore": {
    "zh": "尚未连接到 Curia core",
    "en": "Not connected to Curia core"
  },
  "desktopBridge.thisClientCannotOpenFilesWithTheSystem": {
    "zh": "当前客户端不支持系统打开",
    "en": "This client cannot open files with the system"
  },
  "desktopBridge.thisClientCannotOpenFilesWithOtherApps": {
    "zh": "当前客户端不支持用其他应用打开",
    "en": "This client cannot open files with other apps"
  },
  "discussionRequirements.conciseDiscussion": {
    "zh": "简洁",
    "en": "Concise discussion"
  },
  "discussionRequirements.beSpecificExplainReasoningAndAimForUnder": {
    "zh": "观点具体、说明理由，每次尽量在 600 字以内",
    "en": "Be specific, explain reasoning, and aim for under 600 characters per response"
  },
  "discussionRequirements.compareApproaches": {
    "zh": "方案对比",
    "en": "Compare approaches"
  },
  "discussionRequirements.compareBenefitsCostsRisksAndApplicability": {
    "zh": "比较收益、成本、风险和适用条件",
    "en": "Compare benefits, costs, risks, and applicability"
  },
  "discussionRequirements.inDepthAnalysis": {
    "zh": "深入分析",
    "en": "In-depth analysis"
  },
  "discussionRequirements.developArgumentsFullyWithEvidenceCounterexamplesAndUncertainty": {
    "zh": "充分论证，列出证据、反例与不确定性",
    "en": "Develop arguments fully, with evidence, counterexamples, and uncertainty"
  },
  "discussions.discussing": {
    "zh": "讨论中",
    "en": "Discussing"
  },
  "discussions.pauseAfterThisRound": {
    "zh": "本轮结束后暂停",
    "en": "Pause after this round"
  },
  "discussions.summarized": {
    "zh": "已总结",
    "en": "Summarized"
  },
  "discussions.speaking": {
    "zh": "发言中",
    "en": "Speaking"
  },
  "discussions.round": {
    "zh": "第 {value1} / {value2} 轮",
    "en": "Round {value1} / {value2}"
  },
  "discussions.everyone": {
    "zh": "所有人",
    "en": "Everyone"
  },
  "environmentText.installGitWithYourSystemPackageManager": {
    "zh": "用系统的包管理器安装 git",
    "en": "Install git with your system package manager"
  },
  "environmentText.or": {
    "zh": "{value1} 或 {value2}",
    "en": "{value1} or {value2}"
  },
  "environmentText.foundVersionUnknown": {
    "zh": "已找到，版本未知",
    "en": "Found; version unknown"
  },
  "environmentText.standaloneCliRequired": {
    "zh": "已找到桌面版，请通过 npm 安装独立 CLI",
    "en": "Desktop app found. Install the standalone CLI with npm."
  },
  "environmentText.installed": {
    "zh": "已安装 {value1}",
    "en": "Installed {value1}"
  },
  "environmentText.gitNotFoundTaskWorktreesCannotBeCreated": {
    "zh": "没有找到 Git，任务建不了 worktree",
    "en": "Git not found; task worktrees cannot be created"
  },
  "environmentText.notFound": {
    "zh": "没有找到 {value1}",
    "en": "{value1} not found"
  },
  "environmentText.agentsAreInstalledButNoneAreSignedIn": {
    "zh": "装了 Agent，但都还没登录",
    "en": "Agents are installed, but none are signed in"
  },
  "environmentText.isNotSignedIn": {
    "zh": "{value1} 还没登录",
    "en": "{value1} is not signed in"
  },
  "fileActions.finder": {
    "zh": "访达",
    "en": "Finder"
  },
  "fileActions.fileExplorer": {
    "zh": "资源管理器",
    "en": "File Explorer"
  },
  "fileActions.fileManager": {
    "zh": "文件管理器",
    "en": "File manager"
  },
  "fileActions.cannotShowIn": {
    "zh": "无法在{FILE_MANAGER}中显示：{value2}",
    "en": "Cannot show in {FILE_MANAGER}: {value2}"
  },
  "fileActions.copyFailedTryAgain": {
    "zh": "复制失败，请重试",
    "en": "Copy failed. Try again"
  },
  "fileSearchPanel.replace": {
    "zh": "替换",
    "en": "Replace"
  },
  "fileSearchPanel.matchCase": {
    "zh": "区分大小写",
    "en": "Match case"
  },
  "fileSearchPanel.wholeWord": {
    "zh": "全词匹配",
    "en": "Whole word"
  },
  "fileSearchPanel.regularExpression": {
    "zh": "正则表达式",
    "en": "Regular expression"
  },
  "fileSearchPanel.replaceAll": {
    "zh": "全部替换",
    "en": "Replace all"
  },
  "fileSearchPanel.previousShiftEnter": {
    "zh": "上一个（Shift+Enter）",
    "en": "Previous (Shift+Enter)"
  },
  "fileSearchPanel.nextEnter": {
    "zh": "下一个（Enter）",
    "en": "Next (Enter)"
  },
  "fileSearchPanel.closeEsc": {
    "zh": "关闭（Esc）",
    "en": "Close (Esc)"
  },
  "fileSearchPanel.invalidExpression": {
    "zh": "无效正则",
    "en": "Invalid expression"
  },
  "fileTreeRows.onlyTheFirstEntriesAreShown": {
    "zh": "只显示了前面的条目",
    "en": "Only the first entries are shown"
  },
  "initialMessages.sendIsUnfinishedTryAgain": {
    "zh": "发送尚未完成，请重试",
    "en": "Send is unfinished. Try again"
  },
  "labels.pending": {
    "zh": "未执行",
    "en": "Pending"
  },
  "labels.invalidParams": {
    "zh": "提交内容有空项或格式不符，请检查后重试。",
    "en": "Some required input is empty or invalid. Check it and try again."
  },
  "labels.invalidParamsField": {
    "zh": "提交内容有空项或格式不符（{field}），请检查后重试。",
    "en": "Some required input is empty or invalid ({field}). Check it and try again."
  },
  "labels.pluginIncompatible": {
    "zh": "某个插件与当前 CLI 版本不兼容，加载失败。请移除或更新该插件后重试。",
    "en": "A plugin is incompatible with the current CLI and failed to load. Remove or update it, then retry."
  },
  "labels.pluginIncompatiblePkg": {
    "zh": "插件 {pkg} 与当前 CLI 版本不兼容，加载失败。请移除或更新它后重试。",
    "en": "Plugin {pkg} is incompatible with the current CLI and failed to load. Remove or update it, then retry."
  },
  "labels.workspaceMoved": {
    "zh": "工作目录已变更，旧会话无法恢复。重试将开启新会话。",
    "en": "The workspace moved, so the old session cannot resume. Retrying starts a new session."
  },
  "labels.networkFailure": {
    "zh": "网络或代理连接失败，请检查网络/代理后重试。",
    "en": "Network or proxy connection failed. Check your network/proxy and retry."
  },
  "labels.startFailedGeneric": {
    "zh": "Agent 启动失败，请重试；若持续失败请查看日志或重新检测该 Agent。",
    "en": "The agent failed to start. Retry; if it persists, check the log or re-detect the agent."
  },
  "labels.notAssignedToAgentYet": {
    "zh": "待分派给 Agent",
    "en": "Not assigned to Agent yet"
  },
  "labels.agentIsExecuting": {
    "zh": "执行中",
    "en": "Agent is executing"
  },
  "labels.agentFinishedReviewTheResultThenAcceptRequest": {
    "zh": "待验收，可接受、返修或重做",
    "en": "Agent finished. Review the result, then accept, request changes, or redo"
  },
  "labels.resultAcceptedDependentTasksCanNowRun": {
    "zh": "已验收，后续任务可执行",
    "en": "Result accepted; dependent tasks can now run"
  },
  "labels.cancelledCanBeReopened": {
    "zh": "已取消，可重新打开",
    "en": "Cancelled; can be reopened"
  },
  "labels.notConfiguredOrNotSignedIn": {
    "zh": "还没有设置好或没有登录",
    "en": "Not configured or not signed in"
  },
  "labels.invalidSettings": {
    "zh": "设置不对",
    "en": "Invalid settings"
  },
  "labels.authenticationFailedAccountOrTokenIsInvalidOr": {
    "zh": "认证失败，账号或 token 无效或已过期。",
    "en": "Authentication failed: account or token is invalid or expired"
  },
  "labels.noPermissionToAccessTheseIssues": {
    "zh": "没有权限访问这些 issue",
    "en": "No permission to access these issues"
  },
  "labels.invalidFilterQuery": {
    "zh": "筛选条件写得不对",
    "en": "Invalid filter query"
  },
  "labels.issueNotFoundItMayBeDeletedOr": {
    "zh": "找不到这个 issue，可能已被删除，或者你没有权限查看",
    "en": "Issue not found; it may be deleted or inaccessible"
  },
  "labels.cannotConnect": {
    "zh": "连不上",
    "en": "Cannot connect"
  },
  "labels.responseIsTooLargeAndWasRejected": {
    "zh": "返回的内容太大，已拒绝接收",
    "en": "Response is too large and was rejected"
  },
  "labels.signInCancelled": {
    "zh": "登录已取消",
    "en": "Sign-in cancelled"
  },
  "labels.signInEndedAfterWaitingTooLong": {
    "zh": "太久没有回应，登录已结束",
    "en": "Sign-in ended after waiting too long"
  },
  "labels.squadIsDevelopingStopItOrWaitUntil": {
    "zh": "团队正在开发，请先停止或等待工作完成",
    "en": "Team is developing. Stop it or wait until work finishes"
  },
  "labels.squadIsArchivedRestoreItOrChooseAnother": {
    "zh": "团队已归档，请恢复或选择其他团队",
    "en": "Team is archived. Restore it or choose another"
  },
  "labels.memberExecutionIsCoordinatedByTheSquadUse": {
    "zh": "请在任务的团队面板操作。",
    "en": "Member execution is coordinated by the team. Use the task's team panel"
  },
  "labels.onlyTheLeaderExecutingThisTaskCanAssign": {
    "zh": "只有正在执行任务的主持人可以派活和提交",
    "en": "Only the team lead executing this task can assign work or submit"
  },
  "labels.noSquadRunToResumeStartSquadDevelopment": {
    "zh": "还没有可继续的团队运行，请开始团队开发",
    "en": "No team run to resume. Start team development first"
  },
  "labels.handleUnfinishedOrFailedWorkFirst": {
    "zh": "还有未完成或失败的工作，请先处理",
    "en": "Handle unfinished or failed work first"
  },
  "labels.thisMemberCannotTakeThisAssignment": {
    "zh": "该成员不能承担这次工作",
    "en": "This member cannot take this assignment"
  },
  "labels.schedulingSquadTasksIsNotSupportedYet": {
    "zh": "团队任务暂不支持预约执行",
    "en": "Scheduling team tasks is not supported yet"
  },
  "labels.thisMemberCanOnlyReadTheWorkspaceAssign": {
    "zh": "此成员只读，请让开发成员执行。",
    "en": "This member can only read the workspace. Assign execution to a developer"
  },
  "labels.thisIssueHasAlreadyBeenImportedAsA": {
    "zh": "这个 issue 已经导入成任务了",
    "en": "This issue has already been imported as a task"
  },
  "labels.onlyPngJpegGifAndWebpImagesAre": {
    "zh": "只支持 PNG、JPEG、GIF 和 WebP 图片",
    "en": "Only PNG, JPEG, GIF, and WebP images are supported"
  },
  "labels.imageDimensionsExceed40MillionPixelsOr16384": {
    "zh": "图片尺寸太大（超过 4000 万像素或单边超过 16384）",
    "en": "Image dimensions exceed 40 million pixels or 16384 pixels on one side"
  },
  "labels.imageExceeds10mb": {
    "zh": "图片超过 10MB",
    "en": "Image exceeds 10MB"
  },
  "labels.imageFileNoLongerExists": {
    "zh": "图片文件已经不存在了",
    "en": "Image file no longer exists"
  },
  "labels.tooManySimultaneousImageUploadsTryAgainShortly": {
    "zh": "同时上传的图片太多，请稍后再试",
    "en": "Too many simultaneous image uploads. Try again shortly"
  },
  "labels.upTo20ImagesPerTask": {
    "zh": "一个任务最多 20 张图片",
    "en": "Up to 20 images per task"
  },
  "labels.invalidIssueKey": {
    "zh": "这不是一个有效的 issue key",
    "en": "Invalid issue key"
  },
  "labels.taskSourceNotFound": {
    "zh": "没有这个任务来源",
    "en": "Task source not found"
  },
  "labels.thisTaskWasNotImportedFromASource": {
    "zh": "这个任务不是从任务来源导入的",
    "en": "This task was not imported from a source"
  },
  "labels.aSignInIsAlreadyInProgressFor": {
    "zh": "这个来源已经有一个登录在进行",
    "en": "A sign-in is already in progress for this source"
  },
  "labels.signInHasEnded": {
    "zh": "登录已经结束",
    "en": "Sign-in has ended"
  },
  "labels.thisQuestionHasExpiredSignInAgain": {
    "zh": "这个问题已经过期，请重新登录",
    "en": "This question has expired. Sign in again"
  },
  "labels.thisMoveIsUnavailableInTheCurrentState": {
    "zh": "当前状态不能这样移动",
    "en": "This move is unavailable in the current state"
  },
  "labels.onlyPendingTasksCanStartPreviouslyExecutedTasks": {
    "zh": "仅未执行任务可开始，已执行任务可继续或重做。",
    "en": "Only pending tasks can start; previously executed tasks can be continued or redone"
  },
  "labels.onlyTasksAwaitingReviewOrCompletedTasksCan": {
    "zh": "只有待验收或已完成的任务可以继续或重做",
    "en": "Only tasks awaiting review or completed tasks can be continued or redone"
  },
  "labels.addAProjectFirst": {
    "zh": "请先添加项目",
    "en": "Add a project first"
  },
  "labels.chooseAnAgentFirst": {
    "zh": "请先选择执行的 Agent",
    "en": "Choose an Agent first"
  },
  "labels.projectPathDoesNotExist": {
    "zh": "项目路径不存在",
    "en": "Project path does not exist"
  },
  "labels.projectPathMustBeAbsoluteIsSupported": {
    "zh": "项目路径需要是绝对路径（可以用 ~/ 开头）",
    "en": "Project path must be absolute (~/ is supported)"
  },
  "labels.everyDirectoryMustBeAGitRepositoryWhen": {
    "zh": "涉及多个项目时，每个目录都必须是 Git 仓库",
    "en": "Every directory must be a Git repository when using multiple projects"
  },
  "labels.twoProjectPathsPointToTheSameGit": {
    "zh": "有两个项目路径指向同一个 Git 仓库",
    "en": "Two project paths point to the same Git repository"
  },
  "labels.cannotChangeProjectsWhileExecuting": {
    "zh": "执行中不能修改项目",
    "en": "Cannot change projects while executing"
  },
  "labels.reopenTheCancelledTaskBeforeChangingProjects": {
    "zh": "已取消的任务不能修改项目，先重新打开",
    "en": "Reopen the cancelled task before changing projects"
  },
  "labels.thePrimaryProjectIsFixedAfterChatStarts": {
    "zh": "开始聊天后不可更换主项目，附加项目可增删。",
    "en": "The primary project is fixed after chat starts; additional projects can still be added or removed"
  },
  "labels.thePrimaryProjectCannotBeAReference": {
    "zh": "主项目不能设为只读参考",
    "en": "The primary project cannot be a reference"
  },
  "labels.thisProjectAlreadyHasAWorktree": {
    "zh": "这个项目已经建了 worktree，不能再设为只读参考",
    "en": "This project already has a worktree and cannot become a reference"
  },
  "labels.aReferenceProjectHasNoStartingPoint": {
    "zh": "只读参考的项目没有起点可选",
    "en": "A reference project has no starting point"
  },
  "labels.theTaskBranchAlreadyExistsItsStartingPoint": {
    "zh": "任务分支已经建好，起点不能再改",
    "en": "The task branch already exists; its starting point cannot change"
  },
  "labels.taskIsNotCompletedOrCancelled": {
    "zh": "任务还没完成或取消",
    "en": "Task is not completed or cancelled"
  },
  "labels.eachProjectMustBeAGitRepositoryTo": {
    "zh": "新建 worktree 时，每个项目都必须是 Git 仓库",
    "en": "Each project must be a Git repository to create worktrees"
  },
  "labels.lockedWithGitWorktreeLock": {
    "zh": "已用 git worktree lock 锁定",
    "en": "Locked with git worktree lock"
  },
  "labels.cannotReadItsGitStatus": {
    "zh": "读不了它的 git 状态",
    "en": "Cannot read its Git status"
  },
  "labels.hasUncommittedChanges": {
    "zh": "有没提交的改动",
    "en": "Has uncommitted changes"
  },
  "labels.delegationOpen": {
    "zh": "委派还在进行，结束后才能清理",
    "en": "The delegation is still under way; clean it once it ends"
  },
  "labels.delegationDirty": {
    "zh": "请先提交项目改动，再使用 worktree 委派。",
    "en": "The project has uncommitted changes; commit before delegating in a worktree"
  },
  "labels.worktreeRootNotAbsolute": {"zh": "worktree 存放位置要写绝对路径", "en": "The worktree location must be an absolute path"},
  "labels.worktreeRootNotDirectory": {"zh": "worktree 存放位置不是文件夹", "en": "The worktree location is not a folder"},
  "labels.worktreeRootInHome": {"zh": "worktree 不能放在 Curia 的数据目录里", "en": "Worktrees cannot go inside Curia’s data folder"},
  "labels.worktreeRootInGit": {"zh": "worktree 不能放在 Git 仓库里，否则仓库会多出未跟踪的目录", "en": "Worktrees cannot go inside a Git repository, where they would show up as untracked folders"},
  "labels.worktreeRootUnwritable": {"zh": "无法创建或写入这个文件夹", "en": "This folder cannot be created or written to"},
  "labels.worktreeRootUnavailable": {"zh": "worktree 存放位置不可用，请确认磁盘已连接，或在设置里换一个位置", "en": "The worktree location is unavailable. Check that its disk is connected, or pick another location in Settings"},
  "labels.worktreeRootUnsupported": {"zh": "这个 core 不支持更改 worktree 存放位置", "en": "This core cannot change where worktrees go"},
  "labels.delegationWorktreeUnavailable": {
    "zh": "这个 core 不支持 worktree 委派",
    "en": "This core cannot lay out worktrees for delegations"
  },
  "labels.worktreeCallNotResumable": {
    "zh": "worktree 委派不支持续跑，请重新委派",
    "en": "A worktree delegation cannot be taken up again; delegate anew"
  },
  "labels.hasCommitsNotReachableFromAnotherReference": {
    "zh": "有只在它里面的提交",
    "en": "Has commits not reachable from another reference"
  },
  "labels.worktreeNotFoundItMayHaveBeenDeleted": {
    "zh": "找不到 worktree，可能已删除。",
    "en": "Worktree not found; it may have been deleted"
  },
  "labels.agentIsWorkingInThisDirectory": {
    "zh": "Agent 正在里面工作",
    "en": "Agent is working in this directory"
  },
  "labels.commitOrStashUncommittedChangesFirst": {
    "zh": "有未提交的改动，请先提交或暂存",
    "en": "Commit or stash uncommitted changes first"
  },
  "labels.thisBranchIsCheckedOutInAnotherWorktree": {
    "zh": "这个分支已在另一个 worktree 里检出",
    "en": "This branch is checked out in another worktree"
  },
  "labels.branchNotFound": {
    "zh": "找不到这个分支",
    "en": "Branch not found"
  },
  "labels.failedToSwitchBranch": {
    "zh": "切换分支失败",
    "en": "Failed to switch branch"
  },
  "labels.invalidBranchName": {
    "zh": "分支名不合法",
    "en": "Invalid branch name"
  },
  "labels.invalidTagName": {
    "zh": "标签名不合法",
    "en": "Invalid tag name"
  },
  "labels.aBranchWithThisNameAlreadyExists": {
    "zh": "已经有同名的分支",
    "en": "A branch with this name already exists"
  },
  "labels.noLocalBranchIsCheckedOutSwitchTo": {
    "zh": "当前没有检出的本地分支，请先切换或新建分支",
    "en": "No local branch is checked out. Switch to or create one first"
  },
  "labels.currentBranchHasNoUpstreamAndProjectHas": {
    "zh": "当前分支没有 upstream，项目也没有 origin",
    "en": "Current branch has no upstream and project has no origin"
  },
  "labels.startingPointMustBeABranch": {
    "zh": "起点必须是一个分支",
    "en": "Starting point must be a branch"
  },
  "labels.selectedStartingBranchNotFoundChooseAnotherIn": {
    "zh": "找不到选的起点分支，请在任务详情里重新选择",
    "en": "Selected starting branch not found. Choose another in task details"
  },
  "labels.dependenciesAreNotCompletedAndAcceptedYet": {
    "zh": "依赖的任务还没完成（执行完并验收通过）",
    "en": "Dependencies are not completed and accepted yet"
  },
  "labels.dependencyCyclesAreNotAllowed": {
    "zh": "不能形成循环依赖",
    "en": "Dependency cycles are not allowed"
  },
  "labels.failedToCreateGitWorktree": {
    "zh": "创建 git worktree 失败",
    "en": "Failed to create Git worktree"
  },
  "labels.terminalDaemonIsNotRunningPnpmDevDaemon": {
    "zh": "终端守护进程没有运行（pnpm dev:daemon）",
    "en": "Terminal daemon is not running (pnpm dev:daemon)"
  },
  "labels.serviceStoppedOrPortOwnershipChangedRefreshAnd": {
    "zh": "服务已结束或端口归属发生变化，请刷新后重试",
    "en": "Service stopped or port ownership changed. Refresh and retry"
  },
  "labels.agentCommandClaudeOrCodexNotFoundInstall": {
    "zh": "找不到 claude 或 codex，请安装并加入 PATH。",
    "en": "Agent command (claude or codex) not found. Install it and ensure it is on PATH"
  },
  "labels.thisWindowsCommandRequiresCmdAntumiStartsAgents": {
    "zh": "此命令依赖 cmd，Curia 无法直接启动。请通过 npm、pnpm 安装，或使用原生 .exe。",
    "en": "This Windows command requires cmd. Curia starts Agents without a shell; install through npm or pnpm, or use a native .exe"
  },
  "labels.taskIsStartingPleaseWait": {
    "zh": "任务正在启动，请稍候",
    "en": "Task is starting. Please wait"
  },
  "labels.taskNotFound": {
    "zh": "任务不存在",
    "en": "Task not found"
  },
  "labels.conversationNotFound": {
    "zh": "会话不存在",
    "en": "Conversation not found"
  },
  "labels.thisConversationSAgentIsStartingTryAgain": {
    "zh": "Agent 正在启动，请稍后再试。",
    "en": "This conversation's Agent is starting. Try again shortly"
  },
  "labels.agentConcurrencyLimitReachedWaitForOtherConversations": {
    "zh": "Agent 并发已达上限，请等待其他会话结束或安排稍后执行。",
    "en": "Agent concurrency limit reached. Wait for other conversations or schedule execution"
  },
  "labels.chooseAnotherAgentForHandoff": {
    "zh": "请选择另一个 Agent 进行移交",
    "en": "Choose another Agent for handoff"
  },
  "labels.projectMustBeAnExistingAbsoluteDirectory": {
    "zh": "项目必须是已存在的绝对目录",
    "en": "Project must be an existing absolute directory"
  },
  "labels.upTo10ProjectsPerConversation": {
    "zh": "一条会话最多选择 10 个项目",
    "en": "Up to 10 projects per conversation"
  },
  "labels.theSameProjectDirectoryCannotBeSelectedTwice": {
    "zh": "不能重复选择同一个项目目录",
    "en": "The same project directory cannot be selected twice"
  },
  "labels.thisCoreHasNoSkillsLibrary": {
    "zh": "这个 core 没有技能库",
    "en": "This core has no skills library"
  },
  "labels.onlyHttpsGitRepositoryUrlsAreAccepted": {
    "zh": "只接受 https:// 的 Git 仓库地址",
    "en": "Only https:// Git repository URLs are accepted"
  },
  "labels.thisRepositoryIsAlreadyInstalled": {
    "zh": "这个仓库已经安装",
    "en": "This repository is already installed"
  },
  "labels.noUsableSkillsFoundSkillsNameSkillMd": {
    "zh": "仓库里没有可用的技能",
    "en": "No usable skills found in the repository"
  },
  "labels.skillMarketSearchFailed": {
    "zh": "技能市场搜索失败，稍后重试",
    "en": "Skill market search failed. Try again later"
  },
  "labels.skillRepositoryNotFound": {
    "zh": "没有这个技能仓库",
    "en": "Skill repository not found"
  },
  "labels.noVersionToRollBackTo": {
    "zh": "没有可回退的版本",
    "en": "No version to roll back to"
  },
  "labels.commitNotFoundInRepositoryCheckForUpdates": {
    "zh": "仓库里没有这个提交，请重新检查更新",
    "en": "Commit not found in repository. Check for updates again"
  },
  "labels.twoRepositoriesContainSkillsWithTheSameName": {
    "zh": "两个仓库有同名技能",
    "en": "Two repositories contain skills with the same name"
  },
  "labels.skillFileIsTooLarge": {
    "zh": "技能文件过大",
    "en": "Skill file is too large"
  },
  "labels.thisCoreCannotManageMcpServers": {
    "zh": "当前后台不支持管理 MCP 服务器。",
    "en": "This core cannot manage MCP servers"
  },
  "labels.mcpServerNotFound": {
    "zh": "没有这个 MCP 服务器",
    "en": "MCP server not found"
  },
  "labels.anMcpServerWithThisNameAlreadyExists": {
    "zh": "已经有同名的 MCP 服务器",
    "en": "An MCP server with this name already exists"
  },
  "labels.theSameKeyWasEnteredTwice": {
    "zh": "同一个键填了两次",
    "en": "The same key was entered twice"
  },
  "labels.workingDirectoryMustBeAnAbsolutePath": {
    "zh": "工作目录要写绝对路径",
    "en": "Working directory must be an absolute path"
  },
  "labels.remoteServersRequireHttpsHttpIsAllowedOnly": {
    "zh": "远程服务器只接受 https://，http:// 只能连本机",
    "en": "Remote servers require https://; http:// is allowed only for localhost"
  },
  "labels.thisServerIsNoLongerInTheOriginal": {
    "zh": "这个服务器已经不在原来的配置里了",
    "en": "This server is no longer in the original configuration"
  },
  "labels.thisServerCannotBeImported": {
    "zh": "这个服务器不能导入",
    "en": "This server cannot be imported"
  },
  "labels.agentIsStillStartingWaitBeforeSending": {
    "zh": "Agent 还在启动，稍等再发",
    "en": "Agent is still starting. Wait before sending"
  },
  "labels.agentIsStillProcessingThePreviousMessage": {
    "zh": "Agent 还在处理上一条消息",
    "en": "Agent is still processing the previous message"
  },
  "labels.claudeCodeAcceptsImagesUpTo5mb": {
    "zh": "Claude Code 只接受 5MB 以内的图片",
    "en": "Claude Code accepts images up to 5MB"
  },
  "labels.noTurnIsCurrentlyRunning": {
    "zh": "现在没有进行中的回合",
    "en": "No turn is currently running"
  },
  "labels.thisRequestIsNoLongerAwaitingAnAnswer": {
    "zh": "这个请求已经不再等待回答",
    "en": "This request is no longer awaiting an answer"
  },
  "labels.browserIsNotRunning": {
    "zh": "浏览器没有运行",
    "en": "Browser is not running"
  },
  "labels.theBrowserRunsInTheAntumiAppOpen": {
    "zh": "请先打开 Curia，才能使用内置浏览器。",
    "en": "The browser runs in the Curia app. Open Curia first"
  },
  "labels.antumiAppAndCoreVersionsDifferUpdateThem": {
    "zh": "客户端和后台版本不一致，请一并更新。",
    "en": "Curia app and core versions differ. Update them together"
  },
  "labels.tabHasBeenClosed": {
    "zh": "标签页已经关闭",
    "en": "Tab has been closed"
  },
  "labels.openThisConversationSBrowserPanelFirst": {
    "zh": "先打开这个会话的浏览器面板",
    "en": "Open this conversation's browser panel first"
  },
  "labels.youAreControllingThisTab": {
    "zh": "你正在操作这个标签页",
    "en": "You are controlling this tab"
  },
  "labels.elementIsNoLongerOnThePage": {
    "zh": "页面上找不到这个元素了",
    "en": "Element is no longer on the page"
  },
  "labels.thisConversationSAgentIsNotRunningIn": {
    "zh": "此会话未使用聊天模式。",
    "en": "This conversation's Agent is not running in chat mode"
  },
  "labels.thisIsNotATerminalPanelShellAnd": {
    "zh": "这不是终端面板里的 shell，不能连接",
    "en": "This is not a terminal-panel shell and cannot be connected"
  },
  "labels.agentStartupTimedOut": {
    "zh": "Agent 太久没有完成启动",
    "en": "Agent startup timed out"
  },
  "labels.agentStartupCancelled": {
    "zh": "已取消智能体启动",
    "en": "Agent startup cancelled"
  },
  "labels.agentStopTimedOut": {
    "zh": "尚未确认智能体已停止，请重试",
    "en": "The agent has not confirmed it stopped. Try again."
  },
  "labels.runningDaemonIsTooOldForChatRestart": {
    "zh": "后台版本过旧。请等 Agent 和终端结束，退出 Curia 并结束后台进程，再重新打开；源码运行需重启 pnpm dev:daemon。",
    "en": "Curia's backend (daemon) is an older version and needs a restart: once running agents and terminals are done, quit Curia, end its backend process and open it again. From source, restart pnpm dev:daemon."
  },
  "labels.earlierChatHistoryNotFound": {
    "zh": "找不到更早的聊天记录",
    "en": "Earlier chat history not found"
  },
  "labels.thisOptionIsUnavailableHere": {
    "zh": "这里用不了这个选项",
    "en": "This option is unavailable here"
  },
  "labels.noQueuedMessages": {
    "zh": "没有排队的消息",
    "en": "No queued messages"
  },
  "labels.thisAgentCannotStopBackgroundWork": {
    "zh": "这个 Agent 不能单独停止后台任务",
    "en": "This agent cannot stop background work on its own"
  },
  "labels.noLongerRunningInBackground": {
    "zh": "它已经不在后台运行了",
    "en": "It is no longer running in the background"
  },
  "labels.memberIsEditingHere": {"zh": "成员正在修改该目录，请等修改结束。", "en": "A delegated member is editing files in these folders. Try again once it is done"},
  "labels.redirectNotRunning": {"zh": "成员现在没有在工作，没有可打断的回合", "en": "The member is not at work now; there is no turn to interrupt"},
  "labels.redirectReadOnly": {"zh": "主会话只读，不能继续修改文件。", "en": "The main conversation is read-only now, so a delegation that edits files cannot go on"},
  "labels.redirectParentGone": {"zh": "主会话已不在或已归档", "en": "The main conversation is gone or archived"},
  "labels.thisAgentCannotAcceptInstructionsDuringATurn": {
    "zh": "该智能体不支持运行中追加指令，请排队。",
    "en": "This Agent cannot accept instructions during a turn. Queue the message instead"
  },
  "labels.dependenciesAreUnfinishedContinuePlanningInChatOr": {
    "zh": "依赖未完成，暂时只能规划。可继续聊天或保存计划等待。",
    "en": "Dependencies are unfinished. Continue planning in chat or save the plan until they finish"
  },
  "labels.dependenciesAreUnfinishedYouCanPlanButCannot": {
    "zh": "依赖未完成，暂时只能规划。",
    "en": "Dependencies are unfinished. You can plan but cannot make changes yet"
  },
  "labels.onlyReadOnlyPlansNeedSavingApprovedExecution": {
    "zh": "只读计划需保存，执行计划确认后直接执行。",
    "en": "Only read-only plans need saving; approved execution plans start immediately"
  },
  "labels.onlyRunningTasksCanBeSubmittedForReview": {
    "zh": "只有执行中的任务可以提交验收",
    "en": "Only running tasks can be submitted for review"
  },
  "labels.thisTaskHasNoChatAndCannotBe": {
    "zh": "这个任务没有聊天，不能提交验收",
    "en": "This task has no chat and cannot be submitted for review"
  },
  "labels.agentIsStillWorkingSubmitAfterThisTurn": {
    "zh": "当前回合未结束，请稍后提交。",
    "en": "Agent is still working. Submit after this turn ends"
  },
  "labels.projectChecksAreRunningWaitUntilTheyFinish": {
    "zh": "项目检查正在运行，等它结束",
    "en": "Project checks are running. Wait until they finish"
  },
  "labels.projectChecksFailedOutputWasSentToAgent": {
    "zh": "项目检查未通过，结果已发给 Agent，修复后再提交。",
    "en": "Project checks failed. Output was sent to Agent to fix; submit again afterward"
  },
  "labels.commandsInProjectConfigurationHaveNotBeenApproved": {
    "zh": "项目配置里的命令还没有允许运行",
    "en": "Commands in project configuration have not been approved"
  },
  "labels.projectConfigurationChangedConfirmItAgain": {
    "zh": "项目配置已经变了，请重新确认",
    "en": "Project configuration changed. Confirm it again"
  },
  "labels.thisCoreDoesNotSupportProjectConfiguration": {
    "zh": "这个 core 不支持项目配置",
    "en": "This core does not support project configuration"
  },
  "labels.thisTaskHasNotStartedAChat": {
    "zh": "这个任务还没有开始聊天",
    "en": "This task has not started a chat"
  },
  "labels.reopenTheCancelledTaskBeforeContinuing": {
    "zh": "已取消的任务不能继续，先重新打开",
    "en": "Reopen the cancelled task before continuing"
  },
  "labels.completedTasksCannotBeCancelled": {
    "zh": "已完成的任务不能取消",
    "en": "Completed tasks cannot be cancelled"
  },
  "labels.thisAgentDoesNotSupportThisOperationYet": {
    "zh": "这个 Agent 还做不了这件事",
    "en": "This Agent does not support this operation yet"
  },
  "labels.agentReturnedNoResult": {
    "zh": "Agent 没给出结果",
    "en": "Agent returned no result"
  },
  "labels.agentResponseTimedOut": {
    "zh": "Agent 太久没回应",
    "en": "Agent response timed out"
  },
  "labels.taskHasBeenCancelled": {
    "zh": "任务已经取消了",
    "en": "Task has been cancelled"
  },
  "labels.onlyCancelledTasksCanBeReopened": {
    "zh": "只有已取消的任务可以重新打开",
    "en": "Only cancelled tasks can be reopened"
  },
  "labels.aSuccessorTaskAlreadyContinuesThisTaskIt": {
    "zh": "已有后续重做任务，无法重新打开。",
    "en": "A successor task already continues this task; it cannot be reopened"
  },
  "labels.thisConversationBelongsToATaskContinueFrom": {
    "zh": "这条会话属于一个任务，请从任务那里继续",
    "en": "This conversation belongs to a task. Continue from the task"
  },
  "ChatProjects.addProject": {"zh": "添加项目…", "en": "Add project…"},
  "ChatProjects.addProjectWhenIdle": {"zh": "回合与委派结束后可添加项目", "en": "Add a project after the current turn and delegations finish"},
  "ChatProjects.addProjectConfirmation": {"zh": "添加「{project}」？保留聊天记录，下轮在项目目录中运行，已有文件留在 {path}。", "en": "Add {project} to this chat? The chat history stays here and the next turn runs in the project folder. Existing files stay in {path}."},
  "labels.conversationProjectFixed": {"zh": "仅未归档、无项目且手动发起的会话可添加主项目。", "en": "A primary project can only be added to an unarchived projectless chat you started directly"},
  "labels.conversationsWithoutAProjectRunInAntumiS": {
    "zh": "会话需要先有主项目，才能添加附加项目",
    "en": "The conversation needs a primary project before you can add other projects"
  },
  "labels.thisCoreDoesNotSupportChat": {
    "zh": "这个 core 不支持聊天界面",
    "en": "This core does not support chat"
  },
  "labels.dependenciesAreUnfinishedOnlyPlanningIsAvailable": {
    "zh": "依赖未完成，暂时只能规划。",
    "en": "Dependencies are unfinished. Only planning is available"
  },
  "labels.thisTaskIsAlreadyScheduled": {
    "zh": "这个任务已经预约了",
    "en": "This task is already scheduled"
  },
  "labels.thisScheduleIsNoLongerWaiting": {
    "zh": "这条预约已经不在等待了",
    "en": "This schedule is no longer waiting"
  },
  "labels.thisScheduleIsStarting": {
    "zh": "这条预约正在开始",
    "en": "This schedule is starting"
  },
  "labels.scheduleNotFound": {
    "zh": "找不到这条预约",
    "en": "Schedule not found"
  },
  "labels.onlyConversationSchedulesCarryMessages": {
    "zh": "只有会话的预约带消息",
    "en": "Only conversation schedules carry messages"
  },
  "labels.routineNotFound": {
    "zh": "找不到这个定时任务",
    "en": "Routine not found"
  },
  "labels.groupChatNotFound": {
    "zh": "找不到这个讨论",
    "en": "Discussion not found"
  },
  "labels.groupMembersCannotBeHandedOffToAnother": {
    "zh": "讨论成员不能移交给其他 Agent",
    "en": "Group members cannot be handed off to another Agent"
  },
  "labels.memberNotFoundInGroupChat": {
    "zh": "讨论里没有这个成员",
    "en": "Member not found in discussion"
  },
  "labels.theMentionedMemberIsStillAnsweringWaitUntil": {
    "zh": "成员正在发言，请稍候。",
    "en": "The mentioned member is still answering. Wait until they finish"
  },
  "labels.groupChatIsNotRunning": {
    "zh": "讨论现在没有在进行",
    "en": "Discussion is not running"
  },
  "labels.groupChatIsRunningPauseItOrWait": {
    "zh": "请暂停或等待讨论结束。",
    "en": "Discussion is running. Pause it or wait until it finishes"
  },
  "labels.theChairIsWritingASummary": {
    "zh": "主持人正在写总结",
    "en": "The chair is writing a summary"
  },
  "labels.groupChatHasAlreadyBeenSummarized": {
    "zh": "讨论已经总结过了",
    "en": "Discussion has already been summarized"
  },
  "labels.membersAreSpeakingPauseOrWaitBeforeChanging": {
    "zh": "请暂停或结束当前讨论后再换议题。",
    "en": "Members are speaking. Pause or wait before changing topics"
  },
  "labels.agentReturnedNoTextAnswer": {
    "zh": "Agent 没有给出文字回答",
    "en": "Agent returned no text answer"
  },
  "labels.thisTurnIsUnfinishedWaitBeforeForking": {
    "zh": "本轮结束后可创建分支",
    "en": "You can create a branch after this turn ends"
  },
  "labels.messageNotFound": {
    "zh": "找不到这条消息",
    "en": "Message not found"
  },
  "labels.routineIsPaused": {
    "zh": "定时任务已暂停",
    "en": "Routine is paused"
  },
  "labels.previousRunIsUnfinishedSkippingThisRun": {
    "zh": "上一次运行还没结束，这次跳过",
    "en": "Previous run is unfinished; skipping this run"
  },
  "labels.recurringRuleHasNoTimeSpecified": {
    "zh": "重复规则没有指定时间",
    "en": "Recurring rule has no time specified"
  },
  "labels.routineNeedsInstructionsOrAnImage": {
    "zh": "定时任务需要一条指令或图片",
    "en": "Routine needs instructions or an image"
  },
  "labels.agentExitedWithoutLeavingAResult": {
    "zh": "Agent 没有留下结果就退出了",
    "en": "Agent exited without leaving a result"
  },
  "labels.taskHasAlreadyStarted": {
    "zh": "任务已经开始了",
    "en": "Task has already started"
  },
  "labels.taskIsNoLongerRunning": {
    "zh": "任务已经不在执行了",
    "en": "Task is no longer running"
  },
  "labels.planAnsweredBeforeItsTime": {
    "zh": "计划在预约时间前已经处理",
    "en": "The plan was answered before its time"
  },
  "labels.youResumedThisConversationYourself": {
    "zh": "你自己继续了这条会话",
    "en": "You resumed this conversation yourself"
  },
  "labels.conversationHandedOffToAnotherAgent": {
    "zh": "会话已移交给另一个 Agent",
    "en": "Conversation handed off to another Agent"
  },
  "labels.quotaLimitReachedAgainUsingTheLatestLimit": {
    "zh": "又一次撞到了额度，以新的为准",
    "en": "Quota limit reached again; using the latest limit"
  },
  "labels.autoResumeAfterQuotaResetWasDisabled": {
    "zh": "关掉了额度恢复后自动继续",
    "en": "Auto-resume after quota reset was disabled"
  },
  "labels.thisQuotaLimitEventIsAlreadySettled": {
    "zh": "这次额度用完的处理已经结束",
    "en": "This quota-limit event is already settled"
  },
  "labels.retryingPleaseWait": {
    "zh": "正在重试，稍等",
    "en": "Retrying. Please wait"
  },
  "labels.quotaLimitRecordNotFound": {
    "zh": "找不到这次额度用完的记录",
    "en": "Quota-limit record not found"
  },
  "labels.retryCouldNotResume": {
    "zh": "重试没能继续",
    "en": "Retry could not resume"
  },
  "labels.agentCouldNotStartInChatMode": {
    "zh": "Agent 没能以聊天界面启动",
    "en": "Agent could not start in chat mode"
  },
  "labels.agentSOriginalSessionNoLongerExists": {
    "zh": "Agent 原来的会话已经不在了",
    "en": "Agent's original session no longer exists"
  },
  "labels.cannotOpenPage": {
    "zh": "页面打不开",
    "en": "Cannot open page"
  },
  "labels.commitFailed": {
    "zh": "提交失败",
    "en": "Commit failed"
  },
  "labels.commitWasKeptLocallyButPushFailed": {
    "zh": "提交已经保留在本地，但推送失败",
    "en": "Commit was kept locally, but push failed"
  },
  "labels.gitOperationFailed": {
    "zh": "Git 操作失败",
    "en": "Git operation failed"
  },
  "labels.invalidProjectConfigurationAntumiProjectJson": {
    "zh": "项目配置 .antumi/project.json 有误",
    "en": "Invalid project configuration .antumi/project.json"
  },
  "labels._2502": {
    "zh": "{year}年{value2}",
    "en": "{value2}/{year}"
  },
  "labels.hoursAgo": {
    "zh": "{value1} 小时前",
    "en": "{value1} {value1, plural, one {hour} other {hours}} ago"
  },
  "labels.yesterday": {
    "zh": "昨天",
    "en": "Yesterday"
  },
  "labels.weeksAgo": {
    "zh": "{value1} 周前",
    "en": "{value1} {value1, plural, one {week} other {weeks}} ago"
  },
  "modelCostFormat.commitMessage": {
    "zh": "提交说明",
    "en": "Commit message"
  },
  "modelCostFormat.pullRequest": {
    "zh": "PR 说明",
    "en": "Pull request description"
  },
  "modelCostFormat.memory": {
    "zh": "整理记忆",
    "en": "Memory review"
  },
  "modelCostFormat.totalPricedEstimable": {
    "zh": "共 {value1} 次 · 可计价 {value2} 次 · 可估算 {value3} 次",
    "en": "{value1} total · {value2} priced · {value3} estimable"
  },
  "modelCostFormat.estimatedAtApiListPricesSubscriptionUsageIs": {
    "zh": "按 API 标价折算，订阅额度不等于实际美元扣款。",
    "en": "Estimated at API list prices; subscription usage is not actual dollar billing."
  },
  "modelCostFormat.costMainModel": {
    "zh": "花费：{value1}；主模型：{value2}。",
    "en": "Cost: {value1}; main model: {value2}."
  },
  "modelCostFormat.modelDifferenceSameUsagePricedAtMainModel": {
    "zh": "模型差价 = 同用量按主模型计价 {value1} − 小模型花费 {value2}：{value3}。",
    "en": "Model difference = same usage priced at main model {value1} − small-model cost {value2}: {value3}."
  },
  "modelCostFormat.mainContextOrCallDataMissingEstimatingModel": {
    "zh": "缺少主上下文或调用数据，仅估算模型差价。",
    "en": "Main context or call data missing; estimating model difference only."
  },
  "modelCostFormat.contextSavingsTokensCallsMillionTokens": {
    "zh": "上下文节省 = {value1} token × {value2} 次调用 × {value3}/百万 token：{value4}。",
    "en": "Context savings = {value1} {value1, plural, one {token} other {tokens}} × {value2} calls × {value3}/million tokens: {value4}."
  },
  "modelCostFormat.estimatedSavingsMax0ModelDifferenceContextSavings": {
    "zh": "约省 = max(0, 模型差价 + 上下文节省)：{value1}；不计负值。",
    "en": "Estimated savings = max(0, model difference + context savings): {value1}; negative values excluded."
  },
  "modelCostFormat.modelCallCountsAreConservativeEstimatesAssumeOne": {
    "zh": "模型调用次数为保守估算；无法可靠识别时按一次计算。",
    "en": "Model call counts are conservative estimates; assume one call when uncertain."
  },
  "modelCostFormat.failedOrInterruptedRequestsCountReportedCostsOnly": {
    "zh": "失败或中断只计已报告花费，不计节省。",
    "en": "Failed or interrupted requests count reported costs only, without savings."
  },
  "modelCostFormat.assumesAWarmCacheExcludesFutureCostsOf": {
    "zh": "按缓存仍热估算；不计算这些问答以后留在主上下文里的开销。",
    "en": "Assumes a warm cache; excludes future costs of keeping these exchanges in main context."
  },
  "modelCostFormat.pricesUpdated": {
    "zh": "价格更新日期：{value1}。",
    "en": "Prices updated: {value1}."
  },
  "modelCostFormat.verifiablePricesOrFullBillingDetailsAreMissing": {
    "zh": "缺少可核实价格或完整计价明细，金额未提供。",
    "en": "Verifiable prices or full billing details are missing; cost unavailable."
  },
  "overview.next": {
    "zh": "下次 {value1}",
    "en": "Next {value1}"
  },
  "palettes.work": { "zh": "灰绿色", "en": "Gray green" },
  "palettes.workDescription": { "zh": "柔和灰阶、衬线字体与暖色操作控件", "en": "Soft neutrals, serif type, and warm controls" },
  "palettes.terracotta": {
    "zh": "暖橙色",
    "en": "Warm orange"
  },
  "palettes.antumiDefaultNeutralGraysWithTerracotta": {
    "zh": "Curia 的默认，中性灰阶配赤陶色",
    "en": "Curia default: neutral grays with terracotta"
  },
  "palettes.indigo": {
    "zh": "蓝紫色",
    "en": "Indigo blue"
  },
  "palettes.fromLinearCoolGraysWithIndigo": {
    "zh": "取自 Linear：冷灰和一点靛蓝",
    "en": "From Linear: cool grays with indigo"
  },
  "palettes.nord": {
    "zh": "蓝灰色",
    "en": "Blue gray"
  },
  "palettes.fromNordPolarBlueGraysAndFrost": {
    "zh": "取自 Nord：极地的蓝灰和霜色",
    "en": "From Nord: polar blue-grays and frost"
  },
  "palettes.paper": {
    "zh": "米白色",
    "en": "Warm ivory"
  },
  "palettes.warmPaperInspiredByNotionAndReadersWith": {
    "zh": "取自 Notion 和阅读器的暖纸色，配古铜",
    "en": "Warm paper inspired by Notion and readers, with bronze"
  },
  "palettes.catppuccin": {
    "zh": "淡紫色",
    "en": "Lavender"
  },
  "palettes.fromCatppuccinLatteAndMochaWithLavender": {
    "zh": "取自 Catppuccin：Latte 与 Mocha，配淡紫",
    "en": "From Catppuccin: Latte and Mocha with lavender"
  },
  "planMarkdown.version": {
    "zh": "-第{version}版",
    "en": "-version-{version}"
  },
  "quotaAdviceText.quota": {
    "zh": "{value1}额度",
    "en": "{value1} quota"
  },
  "quotaAdviceText.resetCreditOption": {
    "zh": "有覆盖此额度的重置卡，可在额度用完时手动使用；不会自动恢复",
    "en": "A reset card covers this quota; use it manually when exhausted. Quota will not restore automatically."
  },
  "quotaAdviceText.scheduledCreditOption": {
    "zh": "预计 {at} 发放重置卡，到账后需手动使用；若未到账，仍可能在常规重置前用完",
    "en": "Reset cards are expected {at} and require manual use after arrival; quota may still run out before its regular reset if they do not arrive."
  },
  "quotaAdviceText.unknownResetOption": {
    "zh": "预计 {at} 有重置活动，尚未确认是自动恢复还是发卡；仍需留意额度",
    "en": "A reset event is expected {at}; automatic restoration versus card distribution is unconfirmed. Keep an eye on quota."
  },
  "quotaAdviceText.scheduledResetOption": {
    "zh": "预计 {at} 全员重置；若按期生效，当前额度可撑到那时，无需因此分流；以实际到账为准",
    "en": "A service-wide reset is expected {at}. Current quota should last until then if it arrives on time, so no handoff is needed on that basis; restoration is unconfirmed."
  },
  "quotaAdviceText.beforeExpectedReset": {
    "zh": "，比预计全员重置早 {value1}",
    "en": ", {value1} before the expected service-wide reset"
  },
  "quotaAdviceText.expectedResetFirst": {
    "zh": "若预告按期生效，预计先全员重置",
    "en": "The announced service-wide reset is expected first, if it arrives on time"
  },
  "quotaAdviceText.isAlsoAvailable": {
    "zh": "，也可以放心用 {value1}",
    "en": "; {value1} is also available"
  },
  "quotaAdviceText.leftResetsAtThisPaceAboutMayGo": {
    "zh": "{value1}还剩 {left}%，{reset} 重置，照现在的速度约 {waste}% 会用不上：适合现在跑大任务或并行任务{model}",
    "en": "{value1}{left}% left, resets {reset}. At this pace, about {waste}% may go unused: a good time for large or parallel tasks{model}"
  },
  "quotaAdviceText.beforeReset": {
    "zh": "，比重置早 {value1}",
    "en": ", {value1} before reset"
  },
  "quotaAdviceText.at": {
    "zh": "会在 {value1} ",
    "en": "at {value1} "
  },
  "quotaAdviceText.atThisPaceQuotaRunsOut": {
    "zh": "照现在的速度{value1}{at}用完{early}：{value4}",
    "en": "At this pace, {value1}{at}quota runs out{early}: {value4}"
  },
  "quotaAdviceText.useForLighterWork": {
    "zh": "轻活可以交给 {other}",
    "en": "Use {other} for lighter work"
  },
  "quotaAdviceText.useASmallerModelForLighterWork": {
    "zh": "轻活可以换小一点的模型",
    "en": "Use a smaller model for lighter work"
  },
  "quotaAdviceText.5hQuotaExhaustedResets": {
    "zh": "5h 额度已用完，{reset} 重置",
    "en": "5h quota exhausted; resets {reset}"
  },
  "quotaAdviceText.atThisPace5hQuotaRunsOutBefore": {
    "zh": "照现在的速度 5h 额度会在重置（{reset}）前用完",
    "en": "At this pace, 5h quota runs out before reset ({reset})"
  },
  "quotaAdviceText.useInTheMeantime": {
    "zh": "；在那之前可以先用 {other}",
    "en": "; use {other} in the meantime"
  },
  "quotaAdviceText.waitUntilResetForLargeTasks": {
    "zh": "；大任务可以等重置后再开",
    "en": "; wait until reset for large tasks"
  },
  "quotaAdviceText.exhaustedResetsSwitchModelsFirst": {
    "zh": "{value1}已用完，{reset} 重置：先换其他模型",
    "en": "{value1} exhausted; resets {reset}: switch models first"
  },
  "quotaAdviceText.isUsedSwitchModelsForRoutineWorkAnd": {
    "zh": "{value1}已用 {value2}%：日常改动可以换其他模型，把 {model} 留给难题",
    "en": "{value1} is {value2}% used: switch models for routine work and save {model} for harder tasks"
  },
  "quotaAdviceText.fastPace": {
    "zh": "偏快",
    "en": "Fast pace"
  },
  "quotaAdviceText.atThisPaceRunsOutBeforeReset": {
    "zh": "照现在的速度会在{value1}用完，早于重置",
    "en": "At this pace, runs out {value1}, before reset"
  },
  "quotaAdviceText.mayGoUnused": {
    "zh": "用不完",
    "en": "May go unused"
  },
  "quotaAdviceText.atThisPaceAboutRemainsUnusedAtReset": {
    "zh": "照现在的速度重置时约{value1}%用不上",
    "en": "At this pace, about {value1}% remains unused at reset"
  },
  "quotaAdviceText.quotaResetsSoonWithPlentyLeftUseThis": {
    "zh": "额度快重置了，还剩不少，先用它",
    "en": "Quota resets soon with plenty left; use this Agent first"
  },
  "quotaAdviceText.moreQuotaAvailableThanOtherAgents": {
    "zh": "额度比其他 Agent 宽裕",
    "en": "More quota available than other Agents"
  },
  "quotaNotices.quotaAdvice": {
    "zh": "{value1} 额度建议",
    "en": "{value1} quota advice"
  },
  "quotaNotices.quotaRestored": {
    "zh": "{value1} 额度已恢复",
    "en": "{value1} quota restored"
  },
  "quotaNotices.quotaHasResetAndIsReadyToUse": {
    "zh": "{value1}额度已重置，可以继续用了",
    "en": "{value1} quota has reset and is ready to use"
  },
  "requestPopup.hasAQuestion": {
    "zh": "有个问题",
    "en": "Has a question"
  },
  "requestPopup.planAwaitingApproval": {
    "zh": "计划待批准",
    "en": "Plan awaiting approval"
  },
  "requestPopup.awaitingYourPermission": {
    "zh": "等你允许",
    "en": "Awaiting your permission"
  },
  "routines.tue": {
    "zh": "二",
    "en": "Tue"
  },
  "routines.thu": {
    "zh": "四",
    "en": "Thu"
  },
  "routines.sat": {
    "zh": "六",
    "en": "Sat"
  },
  "routines.everyHours": {
    "zh": "每 {value1} 小时",
    "en": "Every {value1} {value1, plural, one {hour} other {hours}}"
  },
  "routines.dailyAt": {
    "zh": "每天 {value1}",
    "en": "Daily at {value1}"
  },
  "routines.weekdaysAt": {
    "zh": "工作日 {value1}",
    "en": "Weekdays at {value1}"
  },
  "routines.weeklyOnAt": {
    "zh": "每周{value1} {value2}",
    "en": "Weekly on {value1} at {value2}"
  },
  "routines.runsOnlyWhenStartedManually": {
    "zh": "只在手动开始时运行",
    "en": "Runs only when started manually"
  },
  "routines.noNextRun": {
    "zh": "没有下一次",
    "en": "No next run"
  },
  "routines.catchUpOriginally": {
    "zh": "（补跑，原定 {value1}）",
    "en": " (catch-up; originally {value1})"
  },
  "routines.couldNotStart": {
    "zh": "没能开始：{value1}",
    "en": "Could not start: {value1}"
  },
  "routines.skippedPreviousRunUnfinished": {
    "zh": "跳过：上一次还没结束",
    "en": "Skipped: previous run unfinished"
  },
  "routines.cancelled": {
    "zh": "已取消：{value1}",
    "en": "Cancelled: {value1}"
  },
  "routines.completed": {
    "zh": "{at} 完成{late}",
    "en": "{at} completed{late}"
  },
  "routines.failed": {
    "zh": "失败：{value1}{late}",
    "en": "Failed: {value1}{late}"
  },
  "routines.interrupted": {
    "zh": "中断：{value1}",
    "en": "Interrupted: {value1}"
  },
  "routines.interrupted_2626": {
    "zh": "中断",
    "en": "Interrupted"
  },
  "routines.awaitingYourAnswer": {
    "zh": "在等你回答{late}",
    "en": "Awaiting your answer{late}"
  },
  "routines.startedRunning": {
    "zh": "{value1} 开始，进行中{late}",
    "en": "{value1} started; running{late}"
  },
  "routines.done": {
    "zh": "做完了",
    "en": "Done"
  },
  "routines.failed_2630": {
    "zh": "失败：{value1}",
    "en": "Failed: {value1}"
  },
  "routines.interrupted_2631": {
    "zh": "中断了",
    "en": "Interrupted"
  },
  "routines.routine": {
    "zh": "定时任务「{value1}」",
    "en": "Routine “{value1}”"
  },
  "schedules.tomorrow": {
    "zh": "明天 {clock}",
    "en": "Tomorrow {clock}"
  },
  "schedules.startAfter": {
    "zh": "{value1} 之后开始",
    "en": "Start after {value1}"
  },
  "schedules.waitingForQuotaReset": {
    "zh": "等额度恢复（{value1}）",
    "en": "Waiting for quota reset ({value1})"
  },
  "schedules.couldNotStartRetryingLater": {
    "zh": "没能开始，稍后再试（{value1}）",
    "en": "Could not start; retrying later ({value1})"
  },
  "schedules.waitingBehind": {
    "zh": "排在「{value1}」后面",
    "en": "Waiting behind \"{value1}\""
  },
  "schedules.startWhenQuotaResets": {
    "zh": "额度恢复后开始",
    "en": "Start when quota resets"
  },
  "schedules.startingSoonSchedulesForTheSameAgentRun": {
    "zh": "即将开始（同一个 Agent 的预约依次运行）",
    "en": "Starting soon (schedules for the same Agent run sequentially)"
  },
  "schedules.started": {
    "zh": "{value1} 已开始",
    "en": "{value1} started"
  },
  "schedules.executeTask": {
    "zh": "执行任务",
    "en": "Execute task"
  },
  "schedules.openAConversationWithInstructions": {
    "zh": "新开会话执行指令",
    "en": "Open a conversation with instructions"
  },
  "schedules.resumeFromInterruptionAfterQuotaResets": {
    "zh": "额度恢复后从中断处继续",
    "en": "Resume from interruption after quota resets"
  },
  "schedules.resumeAndSend": {
    "zh": "从中断处继续，并发送：",
    "en": "Resume and send:"
  },
  "schedules.send": {
    "zh": "发送：",
    "en": "Send:"
  },
  "schedules.with": {
    "zh": "（附 {pictures}）",
    "en": " (with {pictures})"
  },
  "schedules.resumeAndSend_2646": {
    "zh": "从中断处继续，并发送",
    "en": "Resume and send"
  },
  "schedules.send_2647": {
    "zh": "发送",
    "en": "Send"
  },
  "schedules.resumeFromInterruption": {
    "zh": "从中断处继续",
    "en": "Resume from interruption"
  },
  "schedules.approvePlanOrStartImplementation": {
    "zh": "批准计划或按计划开始实现",
    "en": "Approve plan or start implementation"
  },
  "schedules.resume": {
    "zh": "续跑",
    "en": "Resume"
  },
  "schedules.couldNotResumeAfterQuotaReset": {
    "zh": "额度恢复后没能继续",
    "en": "Could not resume after quota reset"
  },
  "schedules.scheduleFailedToStart": {
    "zh": "预约没能开始",
    "en": "Schedule failed to start"
  },
  "squadProgress.waitingForMemberDelivery": {
    "zh": "等成员交付",
    "en": "Waiting for member delivery"
  },
  "squadProgress.assignmentsQueued": {
    "zh": "{value1} 项工作排队",
    "en": "{value1} {value1, plural, one {assignment} other {assignments}} queued"
  },
  "statFormat.lessThan1Minute": {
    "zh": "不到 1 分钟",
    "en": "Less than 1 minute"
  },
  "statFormat.hM": {
    "zh": "{hours} 小时 {value2} 分",
    "en": "{hours}h {value2}m"
  },
  "statFormat.h": {
    "zh": "{hours} 小时",
    "en": "{hours}h"
  },
  "taskStarts.couldNotFetchLatestCodeUsingTheLocal": {
    "zh": "没能拉取最新的，用的是本地已有的",
    "en": "Could not fetch latest code; using the local copy"
  },
  "taskStarts.noOriginDefaultBranchBranchingFromTheProject": {
    "zh": "没有 origin 的默认分支，从项目当前的分支拉出",
    "en": "No origin default branch; branching from the project's current branch"
  },
  "taskStarts.noOriginDefaultBranchUsingTheProjectS": {
    "zh": "没有 origin 的默认分支，用项目当前的分支",
    "en": "No origin default branch; using the project's current branch"
  },
  "taskStarts.originDefaultBranchFetchedBeforeStarting": {
    "zh": "origin 的默认分支，开始前先拉取",
    "en": "Origin default branch; fetched before starting"
  },
  "taskStarts.dependencyTaskBranch": {
    "zh": "依赖任务「{title}」的分支",
    "en": "Dependency task “{title}” branch"
  },
  "taskStarts.dependencyTaskBranch_2664": {
    "zh": "依赖任务的分支",
    "en": "Dependency task branch"
  },
  "taskStarts.projectSCurrentBranch": {
    "zh": "项目当前的分支",
    "en": "Project's current branch"
  },
  "taskStarts.fetchBeforeStarting": {
    "zh": "开始前先拉取",
    "en": "Fetch before starting"
  },
  "unifiedDiff.lineBeforeDeletion": {
    "zh": "{path}（删除前第 {value2} 行）",
    "en": "{path} (line {value2} before deletion)"
  },
  "unifiedDiff.linesTotal": {
    "zh": "…（共 {value1} 行）",
    "en": "…({value1} {value1, plural, one {line} other {lines}} total)"
  },
  "unsavedEdits.couldNotSave": {
    "zh": "没能保存：{value1}",
    "en": "Could not save: {value1}"
  },
  "usageFormat.dH": {
    "zh": "{value1} 天 {value2} 小时",
    "en": "{value1}d {value2}h"
  },
  "usageFormat.d": {
    "zh": "{value1} 天",
    "en": "{value1}d"
  },
  "usageFormat.today": {
    "zh": "今天 {time}",
    "en": "Today {time}"
  },
  "usageFormat.thisMonth": {
    "zh": "本月",
    "en": "This month"
  },
  "usageFormat.thisDay": {
    "zh": "今天",
    "en": "Today"
  },
  "usageFormat.thisWeek": {
    "zh": "本周",
    "en": "This week"
  },
  "usageFormat.resetsIn": {
    "zh": "{value1}后重置（{value2}）",
    "en": "Resets in {value1} ({value2})"
  },
  "usageFormat.remaining": {
    "zh": "剩 {value}%",
    "en": "{value}% remaining"
  },
  "usageFormat.reset5hAndWeeklyUsage": {
    "zh": "清零 5h 和每周额度",
    "en": "Reset 5h and weekly usage"
  },
  "usageFormat.reset5hUsage": {
    "zh": "清零 5h 额度",
    "en": "Reset 5h usage"
  },
  "usageFormat.resetWeeklyUsage": {
    "zh": "清零每周额度",
    "en": "Reset weekly usage"
  },
  "usageFormat.quotaRemainsUsingTheCardAfterExhaustionOffers": {
    "zh": "现在额度还剩 {value1}%，用完再用更划算。",
    "en": "{value1}% quota remains. Using the card after exhaustion offers more value."
  },
  "usageFormat.useOneCardToImmediatelyThisCannotBe": {
    "zh": "用掉一张，立即{value1}，用掉后不能退回。{room}",
    "en": "Use one card to immediately {value1}. This cannot be undone.{room}"
  },
  "usageFormat.restoreQuota": {
    "zh": "恢复额度",
    "en": "Restore quota"
  },
  "usageFormat.usedOneResetCardQuotaRestored": {
    "zh": "已使用一张重置卡，额度已恢复",
    "en": "Used one reset card; quota restored"
  },
  "usageFormat.noUsedQuotaToResetNoCardConsumed": {
    "zh": "现在没有用掉的额度需要清零，重置卡没有扣",
    "en": "No used quota to reset; no card consumed"
  },
  "usageFormat.noResetCardsAvailable": {
    "zh": "没有可用的重置卡了",
    "en": "No reset cards available"
  },
  "usageFormat.thisResetCardWasAlreadyUsedQuotaRestored": {
    "zh": "这张重置卡已经用过了，额度已恢复",
    "en": "This reset card was already used; quota restored"
  },
  "usageFormat.ago": {
    "zh": "{value1}前",
    "en": "{value1} ago"
  },
  "usageFormat.serviceWideResetAnnouncedPosted": {
    "zh": "已预告全员重置{value1} · {value2}发布",
    "en": "Service-wide reset announced{value1} · Posted {value2}"
  },
  "usageFormat.resetCardDistributionAnnouncedPosted": {
    "zh": "已预告发放重置卡{value1} · {value2}发布",
    "en": "Reset card distribution announced{value1} · Posted {value2}"
  },
  "usageFormat.resetTypeUnknownAnnouncedPosted": {
    "zh": "已预告重置活动（类型待确认）{value1} · {value2}发布",
    "en": "Reset event announced (type unconfirmed){value1} · Posted {value2}"
  },
  "usageFormat.expected": {
    "zh": "，预计{value1}",
    "en": ", expected {value1}"
  },
  "usageFormat.latestResetCardDistributionToAllPaidAccounts": {
    "zh": "上次向付费账号发卡",
    "en": "Last card distribution to paid accounts"
  },
  "usageFormat.latestServiceWideReset": {
    "zh": "上次重置",
    "en": "Last reset"
  },
  "usageFormat.aboutChanceOfAnotherResetWithin48Hours": {
    "zh": "48 小时内重置：约 {value1}%（估算）",
    "en": "48h reset chance: ~{value1}% (estimate)"
  },
  "wireEntries.start": {
    "zh": "启动",
    "en": "Start"
  },
  "wireEntries.sentToAgent": {
    "zh": "发给 Agent",
    "en": "Sent to Agent"
  },
  "wireEntries.agentOutput": {
    "zh": "Agent 输出",
    "en": "Agent output"
  },
  "wireEntries.exit": {
    "zh": "退出",
    "en": "Exit"
  },
  "wireEntries.start_2697": {
    "zh": "启动 {value1}",
    "en": "Start {value1}"
  },
  "wireEntries.exitedWithCode": {
    "zh": "退出，代码 {value1}",
    "en": "Exited with code {value1}"
  },
  "wireEntries.streamDeltas": {
    "zh": "流式增量 × {value1}{value2}",
    "en": "Stream deltas × {value1}{value2}"
  },
  "wireEntries.originallyCharactersOnlyTheBeginningWasRecorded": {
    "zh": "{text}\n…（原本 {value2} 个字符，只记了前面这些）",
    "en": "{text}\n…(Originally {value2} characters; only the beginning was recorded)"
  },
  "worktreeGroups.itsRepositoryCannotBeFound": {
    "zh": "找不到它所属的仓库",
    "en": "Its repository cannot be found"
  },
  "worktreeGroups.agentIsStillOpen": {
    "zh": "Agent 还开着",
    "en": "Agent is still open"
  },
  "worktreeGroups.uncommittedFiles": {
    "zh": "{value1} 个文件没提交",
    "en": "{value1} uncommitted files"
  },
  "worktreeGroups.hasCommitsThatExistOnlyHere": {
    "zh": "有只在这里的提交",
    "en": "Has commits that exist only here"
  },
  "worktreeGroups.readOnlyPlanningCheckout": {
    "zh": "规划用的只读副本",
    "en": "Read-only planning checkout"
  },
  "worktreeGroups.commitsNotMergedInto": {
    "zh": "{count} 个提交还没合进 {into}",
    "en": "{count} {count, plural, one {commit} other {commits}} not merged into {into}"
  },
  "worktreeGroups.mergedInto": {
    "zh": "已合进 {into}",
    "en": "Merged into {into}"
  },
  "chatNotices.resetDate": {
    "zh": "{value1}月{value2}日 ",
    "en": "{value1}/{value2} "
  },
  "ChatWorking.inProgressSuffix": {
    "zh": "中…",
    "en": "…"
  },
  "SourceInboxView.monthAndDay": {
    "zh": "{value1}月{value2}日",
    "en": "{value1}/{value2}"
  },
  "labels.dateAndTime": {
    "zh": "{value1}月{value2}日 {value3}",
    "en": "{value1}/{value2} {value3}"
  },
  "AppUpdate.checkNow": {
    "zh": "检查更新",
    "en": "Check for updates"
  },
  "AppUpdate.checking": {
    "zh": "正在检查…",
    "en": "Checking…"
  },
  "ModelProviderSettings.plan": { "zh": "套餐", "en": "Plan" },
  "ModelProviderSettings.custom": { "zh": "自定义", "en": "Custom" },
  "ModelProviderSettings.cliProxyHint": { "zh": "本机的 CLIProxyAPI，默认端口 8317", "en": "CLIProxyAPI on this machine, port 8317 by default" },
  "ModelProviderSettings.cliProxyNote": { "zh": "使用 CLIProxyAPI 的 access.api-keys，默认端口 8317。代理订阅可能违反服务条款并导致封号，并发或无人值守会增加风险。", "en": "Use access.api-keys from CLIProxyAPI (default port 8317). Proxying subscriptions may violate terms and cause bans; concurrency or unattended use increases risk." },
  "ModelProviderSettings.customHint": { "zh": "自己填地址、Key 和模型", "en": "Your own address, key and models" },
  "ModelProviderSettings.verified": { "zh": "已验证", "en": "Verified" },
  "ModelProviderSettings.verifiedPresetHint": { "zh": "预设已验证", "en": "Verified preset" },
  "ModelProviderSettings.unverified": { "zh": "未验证", "en": "Unverified" },
  "ModelProviderSettings.unverifiedHint": { "zh": "此预设尚未使用实际 Key 验证。", "en": "This preset has not been verified with a real key." },
  "ModelProviderSettings.keyHint": { "zh": "仅存本机，不写入智能体配置、命令行或日志。", "en": "Kept only in Curia on this machine, never in an agent's configuration, command line or logs." },
  "ModelProviderSettings.smallJobs": { "zh": "标题、翻译、提交说明等小任务", "en": "Small jobs such as titles, translations and commit messages" },
  "ModelProviderSettings.smallJobsProvider": { "zh": "用服务商的小模型", "en": "On the provider's small model" },
  "ModelProviderSettings.smallJobsAccount": { "zh": "用 Agent 自己的账号", "en": "On the agent's own account" },
  "ModelProviderSettings.smallJobsOff": { "zh": "不做", "en": "Not done" },
  "ModelProviderSettings.smallJobsHint": { "zh": "仅控制 Curia 的小任务请求，订阅账号建议关闭；智能体自身请求不受影响。", "en": "Controls only Curia’s small requests. Disable for subscription accounts. Agent-initiated requests are unaffected." },
  "ModelProviderSettings.headers": { "zh": "额外请求头", "en": "Extra request headers" },
  "ModelProviderSettings.headersHint": { "zh": "每行一个「名称: 值」，应用于全部请求。禁止填写密钥或 Authorization、x-api-key 等密钥请求头。", "en": "One “Name: value” per line, applied to all requests. Never enter secrets or key-bearing headers such as Authorization and x-api-key." },
  "ModelProviderSettings.headersInvalid": { "zh": "第 {value1} 行无效：格式为「名称: 值」，名称不可重复，不能填写密钥请求头，最多 20 个。", "en": "Line {value1} is wrong: write “Name: value”, not a header that carries the key, each name once, at most 20." },
  "ModelProviderSettings.keyAgain": { "zh": "换了接口地址，要重新填 API Key。", "en": "The address changed: enter the API key again." },
  "ModelProviderSettings.getKey": { "zh": "去控制台获取 ↗", "en": "Get one in the console ↗" },
  "ModelProviderSettings.models": { "zh": "模型", "en": "Models" },
  "ModelProviderSettings.modelsHint": { "zh": "上下文和最大输出可填整数或 200k、1M，留空按保守值估算；思考档位用逗号分隔（如 low, high）。默认模型可在新会话里切换。", "en": "Context and output limits take a whole number or 200k/1M; blank uses a cautious estimate. Separate efforts with commas (e.g. low, high). New conversations can switch the default model." },
  "ModelProviderSettings.modelId": { "zh": "模型 ID", "en": "Model ID" },
  "ModelProviderSettings.modelLabel": { "zh": "显示名称", "en": "Display name" },
  "ModelProviderSettings.efforts": { "zh": "思考档位", "en": "Efforts" },
  "ModelProviderSettings.images": { "zh": "支持图片", "en": "Images" },
  "ModelProviderSettings.newModel": { "zh": "新模型", "en": "New model" },
  "ModelProviderSettings.addModel": { "zh": "添加模型", "en": "Add model" },
  "ModelProviderSettings.removeModel": { "zh": "删除", "en": "Remove" },
  "ModelProviderSettings.pasteModels": { "zh": "批量粘贴", "en": "Paste many" },
  "ModelProviderSettings.pasteHint": { "zh": "每行一个模型 ID", "en": "One model ID a line" },
  "ModelProviderSettings.pasteAdd": { "zh": "添加", "en": "Add" },
  "ModelProviderSettings.rowsInvalid": { "zh": "请检查标红项：模型 ID 非空且唯一；上下文和最大输出填正整数或 200k、1M；思考档位最多 10 个。", "en": "Fix the fields marked red: each model needs an ID of its own; context and output take a whole number or a form such as 200k or 1M; at most 10 efforts." },
  "ModelProviderSettings.modelsFollowPreset": { "zh": "列表随预设更新，手动修改后以自定义配置为准。", "en": "This is the preset's list, updated with Curia's presets; once edited, yours stands." },
  "ModelProviderSettings.restorePresetModels": { "zh": "恢复预设的模型列表", "en": "Restore the preset's models" },
  "ModelProviderSettings.fetchModels": { "zh": "从接口获取模型列表", "en": "Fetch the model list" },
  "ModelProviderSettings.fetchingModels": { "zh": "正在获取模型列表……", "en": "Fetching the model list…" },
  "ModelProviderSettings.fetchModelsNeeds": { "zh": "先填好接口地址和 API Key。", "en": "Fill in an endpoint and the API key first." },
  "ModelProviderSettings.listedSearch": { "zh": "搜索模型", "en": "Search models" },
  "ModelProviderSettings.listedEmpty": { "zh": "接口未列出模型，可在下方手动填写。", "en": "The endpoints listed no models; type them in the model list below." },
  "ModelProviderSettings.listedContext": { "zh": "上下文 {value1}", "en": "{value1} context" },
  "ModelProviderSettings.listedCount": { "zh": "{value1} 个模型", "en": "{value1} models" },
  "ModelProviderSettings.listedTake": { "zh": "使用勾选的 {value1} 个模型", "en": "Use the {value1} checked models" },
  "ModelProviderSettings.tooManyModels": { "zh": "一个服务商最多 {value1} 个模型。", "en": "A provider holds at most {value1} models." },
  "ModelProviderSettings.limitContext": { "zh": "上下文", "en": "Context" },
  "ModelProviderSettings.limitOutput": { "zh": "最大输出", "en": "Max output" },
  "ModelProviderSettings.limitUnknown": { "zh": "未知", "en": "Unknown" },
  "ModelProviderSettings.defaultModel": { "zh": "默认模型", "en": "Default model" },
  "ModelProviderSettings.smallModel": { "zh": "小模型", "en": "Small model" },
  "ModelProviderSettings.smallModelHint": { "zh": "标题、翻译、提交说明这类小任务用它。", "en": "Used for small jobs such as titles, translations and commit messages." },
  "ModelProviderSettings.agents": { "zh": "适用智能体", "en": "Compatible agents" },
  "ModelProviderSettings.agentsNeed": { "zh": "还缺地址：{value1}。", "en": "Missing an address for {value1}." },
  "ModelProviderSettings.agentAddress": { "zh": "{value1}（{value2}）", "en": "{value1} ({value2})" },
  "ModelProviderSettings.listSeparator": { "zh": "、", "en": ", " },
  "ModelProviderSettings.or": { "zh": "或", "en": " or " },
  "ModelProviderSettings.agentsUnservable": { "zh": "{value1} 不支持此接口，只能使用自己的账号。", "en": "{value1} cannot use this provider's endpoints and keep their own accounts." },
  "ModelProviderSettings.addresses": { "zh": "地址", "en": "Addresses" },
  "ModelProviderSettings.anthropicUrl": { "zh": "Anthropic 协议地址", "en": "Anthropic endpoint" },
  "ModelProviderSettings.anthropicUrlHint": { "zh": "适用于 Claude Code、DSH、OpenCode、Pi、ZCode；例如 https://api.example.com/anthropic，不用加 /v1。", "en": "For Claude Code, DSH, OpenCode, Pi and ZCode; e.g. https://api.example.com/anthropic, without /v1." },
  "ModelProviderSettings.keyHeader": { "zh": "Key 放在", "en": "Key goes in" },
  "ModelProviderSettings.responsesUrl": { "zh": "OpenAI Responses 地址", "en": "OpenAI Responses endpoint" },
  "ModelProviderSettings.responsesUrlHint": { "zh": "Codex 必需；DSH、OpenCode、Pi、ZCode 也可使用。", "en": "Required for Codex; DSH, OpenCode, Pi and ZCode can use it too." },
  "ModelProviderSettings.chatUrl": { "zh": "OpenAI Chat Completions 地址", "en": "OpenAI Chat Completions endpoint" },
  "ModelProviderSettings.openaiUrlHint": { "zh": "DSH、OpenCode、Pi、ZCode 可使用。填到 /chat/completions 之前那一级。", "en": "DSH, OpenCode, Pi and ZCode can use it. Give the address up to, not including, /chat/completions." },
  "ModelProviderSettings.badUrl": { "zh": "地址要用 http:// 或 https://，不能带账号密码、? 参数或 # 片段。", "en": "Use http:// or https://, with no user name, password, ? query or # fragment." },
  "ModelProviderSettings.testing": { "zh": "正在逐一测试接口和模型…", "en": "Testing: one short request per endpoint and model…" },
  "ModelProviderSettings.noResponse": { "zh": "没有回应", "en": "no response" },
  "ModelProviderSettings.probeFailedHint": { "zh": "按报错检查 Key、接口地址或模型 ID。", "en": "The key, address or model name may be wrong; the provider's own words above say which." },
  "ModelProviderSettings.summary": { "zh": "适用：{value1} · 默认模型：{value2}", "en": "For {value1} · default model {value2}" },
  "ModelProviderSettings.noKey": { "zh": "还没有 API Key", "en": "No API key yet" },
  "ModelProviderSettings.console": { "zh": "控制台看用量 ↗", "en": "Usage in the console ↗" },
  "ModelProviderSettings.removeWarning": { "zh": "删除后，用它的会话和任务不能再继续，直到重新添加。", "en": "Conversations and tasks on it cannot go on until it is added again." },
  "CcSwitchImport.notFound": {"zh": "未找到 CC Switch 数据。请选择包含 cc-switch.db 或旧版 config.json 的目录。", "en": "CC Switch data was not found. Enter the directory containing cc-switch.db or the legacy config.json."},
  "CcSwitchImport.readFailed": {"zh": "读取失败，请检查文件格式、权限及条目数量（最多 500 项）。", "en": "Could not read CC Switch data. Check its format, permissions and number of entries (up to 500)."},
  "CcSwitchImport.expired": {"zh": "导入预览已过期，请重新读取 CC Switch。", "en": "The import preview has expired. Read CC Switch again."},
  "CcSwitchImport.invalidSelection": {"zh": "导入选项无效，请重新读取 CC Switch。", "en": "The import selection is invalid. Read CC Switch again."},
  "CcSwitchImport.title": {"zh": "从 CC Switch 导入", "en": "Import from CC Switch"},
  "CcSwitchImport.back": {"zh": "返回服务商", "en": "Back to providers"},
  "CcSwitchImport.hint": {"zh": "一次性导入 Claude Code、Codex 的 API 服务商（含未启用项）；保留原配置，密钥存入 Curia。订阅和 OAuth 沿用本机。", "en": "One-time import of Claude Code and Codex API providers, including inactive entries. Original data is kept, keys are stored in Curia, and subscriptions/OAuth use local configuration."},
  "CcSwitchImport.directory": {"zh": "数据目录", "en": "Data directory"},
  "CcSwitchImport.locationHint": {"zh": "默认读取后端主机用户目录下的 .cc-switch。", "en": "Blank uses .cc-switch in the backend host’s user home."},
  "CcSwitchImport.read": {"zh": "读取服务商", "en": "Read providers"},
  "CcSwitchImport.reading": {"zh": "正在读取 CC Switch…", "en": "Reading CC Switch…"},
  "CcSwitchImport.importing": {"zh": "正在导入服务商…", "en": "Importing providers…"},
  "CcSwitchImport.failed": {"zh": "导入失败，请检查错误提示和数据目录后重试。", "en": "The operation did not finish. Check the error and data directory, then retry."},
  "CcSwitchImport.empty": {"zh": "没有找到可预览的服务商。", "en": "No providers found to preview."},
  "CcSwitchImport.fetchModels": {"zh": "未配置模型名时会尝试获取列表，失败则跳过。", "en": "No saved model name. Import will try to list models from the API; the entry is skipped if this fails."},
  "CcSwitchImport.selected": {"zh": "已选择 {count} 项", "en": "{count} selected"},
  "CcSwitchImport.import": {"zh": "导入所选服务商", "en": "Import selected providers"},
  "CcSwitchImport.imported": {"zh": "已导入", "en": "Imported"},
  "CcSwitchImport.summary": {"zh": "导入 {imported} 项，跳过 {skipped} 项，失败 {failed} 项。", "en": "Imported {imported}, skipped {skipped}, failed {failed}."},
  "CcSwitchImport.issue.unsupported": {"zh": "此应用或接口类型暂不支持导入。", "en": "This app or API type is not supported for import yet."},
  "CcSwitchImport.issue.managed-account": {"zh": "官方账号或 OAuth 托管配置，请继续沿用本机配置。", "en": "Official account or managed OAuth configuration. Keep using local configuration."},
  "CcSwitchImport.issue.missing-key": {"zh": "没有可读取的 API Key，无法导入。", "en": "No readable API key; cannot import."},
  "CcSwitchImport.issue.missing-endpoint": {"zh": "没有保存 API 地址，无法导入。", "en": "No saved API endpoint; cannot import."},
  "CcSwitchImport.issue.invalid-config": {"zh": "配置不完整或包含 Curia 不支持的字段，无法导入。", "en": "The configuration is incomplete or incompatible with Curia; cannot import."},
  "CcSwitchImport.issue.duplicate": {"zh": "Curia 已有相同的服务商，已跳过。", "en": "The same provider already exists in Curia; skipped."},
  "CcSwitchImport.issue.models-unavailable": {"zh": "模型列表获取失败，已跳过。补充模型配置后重试。", "en": "Could not list models. This entry was not imported; add its model configuration in CC Switch and read it again."},
  "CcSwitchImport.issue.save-failed": {"zh": "未能保存本项，其他已成功导入的服务商不受影响。", "en": "Could not save this entry. Successfully imported providers are unaffected."},
  "ModelProviderSettings.add": { "zh": "添加服务商", "en": "Add provider" },
  "ModelProviderSettings.edit": { "zh": "编辑服务商", "en": "Edit provider" },
  "ModelProviderSettings.noCompatibleAgents": { "zh": "请先填写兼容的接口地址。", "en": "Enter a compatible endpoint first." },
  "CcSwitchImport.unsupportedCore": { "zh": "当前核心不支持 CC Switch 导入。", "en": "This core does not support CC Switch import." },
  "CcSwitchImport.done": { "zh": "完成", "en": "Done" },
  "CcSwitchImport.readAgain": { "zh": "继续导入", "en": "Import more" },
  "SettingsPage.modelProviders": { "zh": "服务商", "en": "Providers" },
  "ProviderPicker.provider": { "zh": "服务商", "en": "Provider" },
  "ProviderPicker.ownAccount": { "zh": "本机配置", "en": "Local configuration" },
  "ProviderPicker.manage": { "zh": "管理服务商…", "en": "Manage providers…" },
  "RouteBadge.onProvider": { "zh": "当前会话固定使用「{value1}」。", "en": "Runs on {value1}, fixed for this conversation" },
  "RouteBadge.ownAccount": { "zh": "服务商「{value2}」不服务 {value1}，它沿用本机的账号或服务商配置", "en": "{value2} does not serve {value1}, which uses its local account or provider configuration" },
  "RouteBadge.ownAccountShort": { "zh": "本机配置", "en": "Local configuration" },
  "RouteBadge.unavailable": { "zh": "服务商「{value1}」已删除或没有 Key，补上之前 Agent 不能继续", "en": "{value1} is gone or has no key; the agent cannot go on until it is back" },
  "RouteBadge.removedProvider": { "zh": "已删除的服务商", "en": "Removed provider" },
  "AgentAccounts.title": { "zh": "账号", "en": "Accounts" },
  "AgentAccounts.onServer": {"zh": "账号登录在后端服务器。请按服务器终端提示操作，或为 Agent 添加服务商。", "en": "The backend runs on a server, so accounts sign in there: adding one opens a terminal on the server; follow its prompts. You can also give an Agent a model provider."},
  "AgentAccounts.own": { "zh": "本机账号", "en": "Default account" },
  "AgentAccounts.unnamed": { "zh": "账号 {value1}", "en": "Account {value1}" },
  "AgentAccounts.active": { "zh": "当前", "en": "Active" },
  "AgentAccounts.makeActive": { "zh": "设为当前", "en": "Make active" },
  "AgentAccounts.signIn": { "zh": "登录", "en": "Sign in" },
  "AgentAccounts.signInAgain": { "zh": "重新登录", "en": "Sign in again" },
  "AgentAccounts.add": { "zh": "添加 {value1} 账号", "en": "Add {value1} account" },
  "AgentAccounts.optionalName": { "zh": "名称（可选）", "en": "Name (optional)" },
  "AgentAccounts.namePlaceholder": { "zh": "例如「工作」", "en": "e.g. Work" },
  "AgentAccounts.addAndSignIn": { "zh": "添加并登录", "en": "Add and sign in" },
  "AgentAccounts.signInHint": { "zh": "按终端提示登录或在浏览器授权，完成后自动更新状态。", "en": "Follow the terminal below to sign in or authorize in your browser; the account status updates when finished." },
  "AgentAccounts.rename": { "zh": "改名", "en": "Rename" },
  "AgentAccounts.removeWarning": { "zh": "删除会退出账号并清除其配置目录，会话历史保留。", "en": "Signs this account out and deletes its config folder; conversation history stays with your own." },
  "AgentAccounts.autoSwitch": { "zh": "额度用尽时自动切换账号", "en": "Switch accounts when quota runs out" },
  "AgentAccounts.autoSwitchDescription": { "zh": "全部账号额度耗尽时，等待最早重置。", "en": "When every account is spent, wait for the earliest reset." },
  "AgentAccounts.manage": { "zh": "管理账号…", "en": "Manage accounts…" },
  "AgentAccounts.switchTo": { "zh": "切换到 {value1}", "en": "Switch to {value1}" },
  "AgentAccounts.noUsage": { "zh": "还没有额度数据", "en": "No usage yet" },
  "AgentAccounts.spent": { "zh": "已用完", "en": "Spent" },
  "AgentAccounts.switchedTo": { "zh": "已换到账号「{value1}」继续", "en": "Moved to {value1} and went on" },
  "AgentAccounts.switchingTo": { "zh": "额度用完，正在换到账号「{value1}」继续", "en": "Usage limit reached; going on with {value1}" },
  "AgentAccounts.apiKey": { "zh": "API Key", "en": "API key" },
  "AgentAccounts.edition": { "zh": "版本", "en": "Edition" },
  "AgentAccounts.site": { "zh": "登录站点", "en": "Sign-in site" },
  "AgentAccounts.openSignInLink": { "zh": "打开登录链接", "en": "Open sign-in link" },
  "AgentAccounts.copySignInLink": { "zh": "复制链接", "en": "Copy link" },
  "AgentAccounts.signInLinkCopied": { "zh": "已复制", "en": "Copied" },
  "AgentAccounts.freshBrowserHint": { "zh": "登录其他账号前，请退出浏览器当前的 {value1} 账号，或用无痕窗口打开登录链接。", "en": "To add a different account, first sign out of the {value1} account in your browser, or open the sign-in link in a private window; otherwise the page authorizes the account the browser is already signed in to." },
  "AgentAccounts.duplicate": { "zh": "「{value1}」已添加。请先退出浏览器已登录的 {value2} 账号，或在无痕窗口打开登录链接，再试一次。", "en": "That is the same account as {value1}, so none was added. The {value2} authorization page uses the account the browser is already signed in to: sign out of it in the browser, or open the sign-in link in a private window, then add again." },
  "AgentAccounts.unsharedConfig": { "zh": "此账号未共享本机账号的 {files}。", "en": "This account has separate settings for {files}." },
  "AgentAccounts.addKey": { "zh": "添加", "en": "Add" },
  "AgentAccounts.changeKey": { "zh": "更换 API Key", "en": "Change API key" },
  "AgentAccounts.keyAccount": { "zh": "API Key · {value1}", "en": "API key · {value1}" },
  "AccountPicker.label": { "zh": "账号", "en": "Account" },
  "AccountPicker.followActive": { "zh": "当前账号", "en": "Active account" },
  "AccountPicker.followActiveDescription": { "zh": "跟随状态栏的当前账号（{value1}）", "en": "Follows the status bar’s active account ({value1})" },
  "AccountPicker.afterTurn": { "zh": "本轮结束后再切换账号", "en": "Switch accounts after this turn" },
  "AccountPicker.restarts": { "zh": "切换后会用新账号重新接上这个会话", "en": "Switching resumes this conversation on the new account" },
  "GitPage.amend": {"zh": "修改上一次提交（Amend）", "en": "Amend last commit"},
"GitPage.noRemote": {"zh": "没有配置远端", "en": "No remote configured"},
"GitPage.noBranch": {"zh": "当前不在任何分支上", "en": "Not on a branch"},
"GitPage.pullNeedsCleanTree": {"zh": "有未提交的改动，先提交后再拉取", "en": "Commit your changes before pulling"},
  "GitPage.amendExplained": {"zh": "把改动并进上一次提交，并用上面的说明替换它原来的说明。", "en": "Folds the changes into the last commit and replaces its message with the one above."},
  "GitPage.amendPushed": {"zh": "上一次提交已经推送到 {upstream}，修改后要强制推送才能更新远端。", "en": "The last commit is already on {upstream}; after amending, only a force push updates it."},
  "GitPush.force": {"zh": "强制推送（--force-with-lease）", "en": "Force push (--force-with-lease)"},
  "GitPush.forcePush": {"zh": "强制推送", "en": "Force push"},
  "GitPush.outgoingFailed": {"zh": "读取要推送的提交失败", "en": "Could not read the commits to push"},
  "GitPush.forceExplained": {"zh": "本地分支将替换 {target}，远端独有的提交会丢失。如果上次 Fetch 后远端有新推送，Git 会拒绝覆盖。", "en": "Replaces {target} with the local branch, dropping commits the branch lacks. If someone pushed since the last fetch, the push is refused rather than overwrite their work."},
  "GitPage.cherryPick": {"zh": "Cherry-Pick 到当前分支", "en": "Cherry-pick onto current branch"},
  "GitPage.revertCommit": {"zh": "撤销此提交（Revert）", "en": "Revert commit"},
  "GitPage.pickUnfinished": {"zh": "Cherry-Pick 尚未完成", "en": "Cherry-pick is unfinished"},
  "GitPage.revertUnfinished": {"zh": "撤销提交尚未完成", "en": "Revert is unfinished"},
  "GitPage.finishPick": {"zh": "完成 Cherry-Pick", "en": "Finish cherry-pick"},
  "GitPage.finishRevert": {"zh": "完成撤销", "en": "Finish revert"},
  "GitPage.abortPick": {"zh": "中止 Cherry-Pick…", "en": "Abort cherry-pick…"},
  "GitPage.abortRevert": {"zh": "中止撤销…", "en": "Abort revert…"},
  "GitPage.abortPickTitle": {"zh": "中止 Cherry-Pick", "en": "Abort cherry-pick"},
  "GitPage.abortRevertTitle": {"zh": "中止撤销", "en": "Abort revert"},
  "GitPage.abortPickExplained": {"zh": "中止 Cherry-Pick 后，分支将回到操作前，已做的冲突处理会丢失。", "en": "Abort this cherry-pick and return the branch to where it was; conflict resolutions are discarded."},
  "GitPage.abortRevertExplained": {"zh": "中止撤销后，分支将回到操作前，已做的冲突处理会丢失。", "en": "Abort this revert and return the branch to where it was; conflict resolutions are discarded."},
  "GitHandoff.failedTitle": {"zh": "Git 操作失败", "en": "Git operation failed"},
  "GitHandoff.conflictTitle": {"zh": "出现冲突", "en": "Conflicts"},
  "GitHandoff.conflictBody": {"zh": "git {operation} 遇到冲突，{count} 个文件待处理。", "en": "git {operation} stopped on conflicts in {count} {count, plural, one {file} other {files}}."},
  "GitHandoff.handOff": {"zh": "交给智能体处理", "en": "Hand to an agent"},
  "GitHandoff.handOffHint": {"zh": "新会话将带入分支、冲突文件和代码。确认后发送。", "en": "Opens a new conversation with the branch and the conflicting files and code, for you to read over and send."},
  "GitHandoff.handOffFailureHint": {"zh": "新会话将带入分支和 Git 输出。确认后发送。", "en": "Opens a new conversation with the branch and git's output, for you to read over and send."},
  "GitHandoff.failureIntro": {"zh": "我在 Curia 的 Git 页面执行 git {operation} 时失败了，请帮我处理。", "en": "git {operation} failed on Curia's Git page. Please sort it out."},
  "GitHandoff.conflictIntro": {"zh": "我在 Curia 的 Git 页面执行 git {operation} 时出现了冲突，请帮我解决。", "en": "git {operation} stopped on conflicts on Curia's Git page. Please resolve them."},
  "GitHandoff.directory": {"zh": "仓库目录", "en": "Repository"},
  "GitHandoff.branch": {"zh": "当前分支", "en": "Current branch"},
  "GitHandoff.operation": {"zh": "执行的操作", "en": "Operation"},
  "GitHandoff.output": {"zh": "Git 的输出：", "en": "Git said:"},
  "GitHandoff.conflictedFiles": {"zh": "冲突的文件：", "en": "Conflicted files:"},
  "GitHandoff.cut": {"zh": "…（其余省略，请直接读文件）", "en": "… (more in the file)"},
  "GitHandoff.failureAsk": {"zh": "先查明失败的原因，再在这个目录里处理好，完成原本要做的操作。不要强制推送，不要丢弃未提交的改动；需要做有风险的操作时先问我。做完告诉我做了什么。", "en": "Find out why it failed, then fix it in this directory and finish the operation. Don't force-push or discard uncommitted changes; ask me before anything risky. Tell me what you did."},
  "GitHandoff.conflictAsk": {"zh": "逐个解决冲突，保留两边都需要的改动；拿不准的地方先问我。解决后完成这次操作（合并就提交，变基就继续），不要 push。做完告诉我每个文件是怎么解决的。", "en": "Resolve each conflict, keeping what both sides need; ask me where unsure. Then finish the operation (commit a merge, continue a rebase) without pushing. Tell me how you resolved each file."},
  "GitInspector.updateFromRemote": {
    "zh": "从远端更新",
    "en": "Update from remote"
  },
  "GitInspector.updateBranch": {
    "zh": "更新 {branch}",
    "en": "Update {branch}"
  },
  "GitInspector.updateDiverged": {
    "zh": "{branch} 与 {upstream} 已分叉。本地领先 {ahead} 个提交，落后 {behind} 个提交。请选择更新方式。",
    "en": "{branch} and {upstream} have diverged: {ahead} local commits are not pushed and the remote has {behind} new ones. Choose how to bring the remote commits in:"
  },
  "GitInspector.updateMerge": {
    "zh": "合并（Merge）",
    "en": "Merge"
  },
  "GitInspector.updateMergeDescription": {
    "zh": "多出一个合并提交，本地提交保持原样。",
    "en": "Adds a merge commit and leaves your local commits as they are."
  },
  "GitInspector.updateRebase": {
    "zh": "变基（Rebase）",
    "en": "Rebase"
  },
  "GitInspector.updateRebaseDescription": {
    "zh": "将本地提交移到远端提交之后，保留线性历史。请勿对已推送的提交变基。",
    "en": "Replays your local commits on top of the remote ones for a straight history. Do not rebase commits you have already pushed."
  },
  "GitInspector.updateStashNote": {
    "zh": "有未提交的改动时，会先暂存起来，更新完再放回。",
    "en": "Uncommitted changes are stashed first and put back afterwards."
  },
  "GitInspector.upToDate": {
    "zh": "{branch} 已是最新。",
    "en": "{branch} is up to date."
  },
  "GitInspector.updated": {
    "zh": "{branch} 已更新，拉入 {count} 个提交。",
    "en": "{branch} updated with {count} incoming commits."
  },
  "GitInspector.stashKept": {
    "zh": "未提交的改动仍在 stash（antumi-update:{branch}）。请在终端用 git stash pop 恢复。",
    "en": "Your uncommitted changes did not apply cleanly and wait in the stash (antumi-update:{branch}); run git stash pop in a terminal."
  },
  "GitInspector.rebaseConflicts": {
    "zh": "变基出现冲突，请处理下面列出的文件。",
    "en": "Rebase conflicts found. Resolve the files listed below."
  },
  "GitInspector.rebaseIsUnfinished": {
    "zh": "变基尚未完成",
    "en": "Rebase is unfinished"
  },
  "GitInspector.continueRebase": {
    "zh": "继续变基",
    "en": "Continue rebase"
  },
  "GitInspector.abortRebase": {
    "zh": "中止变基…",
    "en": "Abort rebase…"
  },
  "GitInspector.abortRebaseTitle": {
    "zh": "中止变基",
    "en": "Abort rebase"
  },
  "GitInspector.abortRebaseExplained": {
    "zh": "中止这次变基，分支回到更新之前的样子。",
    "en": "Abort this rebase and return the branch to where it was before the update."
  },
  "GitInspector.aheadBehind": {
    "zh": "落后 {behind} 个提交 · 领先 {ahead} 个提交",
    "en": "{behind} behind · {ahead} ahead"
  },
  "labels.branchDivergedSwitchToUpdate": {
    "zh": "这个分支和远端已分叉，切换到这个分支后再更新。",
    "en": "This branch has diverged from its remote; switch to it to update it."
  },
  "GitPush.pushTo": {
    "zh": "推送到 {name}",
    "en": "Push to {name}"
  },
  "GitPush.remote": {
    "zh": "远端",
    "en": "Remote"
  },
  "GitPush.target": {
    "zh": "远端分支",
    "en": "Remote branch"
  },
  "GitPush.otherName": {
    "zh": "目标分支是 {name}，当前分支的上游是 {upstream}。",
    "en": "The target is {name}, not a branch of the same name: this branch's upstream is {upstream}."
  },
  "GitPush.otherNameNoUpstream": {
    "zh": "目标是 {name}，不是同名分支。",
    "en": "The target is {name}, not a branch of the same name."
  },
  "GitPush.newAndUpstream": {
    "zh": "新分支并跟踪",
    "en": "New, and tracked"
  },
  "GitPush.new": {
    "zh": "新分支",
    "en": "New"
  },
  "GitPush.commits": {
    "zh": "将推送 {count} 个提交",
    "en": "{count} {count, plural, one {commit} other {commits}} to push"
  },
  "GitPush.loading": {
    "zh": "正在计算要推送的提交…",
    "en": "Working out what to push…"
  },
  "GitPush.nothing": {
    "zh": "没有要推送的提交。",
    "en": "No commits to push."
  },
  "GitPush.more": {
    "zh": "还有 {count} 个…",
    "en": "{count} more…"
  },
  "GitPush.keepsUpstream": {
    "zh": "跟踪关系不变（仍是 {upstream}）。",
    "en": "The upstream stays {upstream}."
  },
  "GitPush.setsUpstream": {
    "zh": "推送后设为这个分支的上游。",
    "en": "It becomes this branch's upstream."
  },
  "GitPush.createsUpstream": {
    "zh": "推送将新建远端分支 {name} 并设为上游。",
    "en": "The remote has no {name} yet: the push creates it and makes it this branch's upstream."
  },
  "GitPush.creates": {
    "zh": "远端还没有 {name}：推送后新建。",
    "en": "The remote has no {name} yet: the push creates it."
  },
  "GitPush.rememberedMerge": {
    "zh": "推送被拒时会自动合并后重推。",
    "en": "A rejected push is merged and pushed again automatically."
  },
  "GitPush.rememberedRebase": {
    "zh": "推送被拒时会自动变基后重推。",
    "en": "A rejected push is rebased and pushed again automatically."
  },
  "GitPush.askEachTime": {
    "zh": "改为每次询问",
    "en": "Ask each time"
  },
  "GitPush.rejectedTitle": {
    "zh": "推送被拒",
    "en": "Push rejected"
  },
  "GitPush.rejectedExplained": {
    "zh": "远端 {target} 有新提交。请先合入本地，再推送。",
    "en": "{target} has commits this branch lacks; bring them in before pushing."
  },
  "GitPush.rememberChoice": {
    "zh": "记住这次的选择，以后自动这样更新",
    "en": "Remember this choice and update this way from now on"
  },
  "GitPush.mergeAndPush": {
    "zh": "合并后重推",
    "en": "Merge and push"
  },
  "GitPush.rebaseAndPush": {
    "zh": "变基后重推",
    "en": "Rebase and push"
  },
  "GitPush.pushed": {
    "zh": "已推送到 {target}。",
    "en": "Pushed to {target}."
  },
  "GitPush.updateStopped": {
    "zh": "更新停在冲突上，没有重推；解决后再推送。",
    "en": "The update stopped on conflicts and nothing was pushed; push again once they are resolved."
  },
  "GitInspector.trackedBranch": {
    "zh": "跟踪的远端分支",
    "en": "Tracked branch"
  },
  "GitInspector.noTrackedBranch": {
    "zh": "无",
    "en": "None"
  },
  "GitInspector.untrack": {
    "zh": "取消跟踪",
    "en": "Track none"
  },
  "labels.notPushed": {
    "zh": "没有推送",
    "en": "Not pushed"
  },
  "labels.pushRejected": {
    "zh": "推送被拒",
    "en": "Push rejected"
  },
  "UsageAnalytics.stale": {"zh": "额度数据已过时", "en": "Quota reading is stale"},
  "UsageAnalytics.idle": {"zh": "近期额度无增长", "en": "No recent quota growth"},
  "UsageAnalytics.insufficient": {"zh": "样本不足", "en": "Not enough samples"},
  "UsageAnalytics.windowAverage": {"zh": "按窗口平均速度", "en": "Window average rate"},
  "UsageAnalytics.recentRate": {"zh": "按最近一小时速度", "en": "Rate over the last hour"},
  "UsageAnalytics.resetFirst": {"zh": "预计重置前不会用完", "en": "Not expected to run out before reset"},
  "UsageAnalytics.exhaustsAt": {"zh": "预计 {at} 用完", "en": "Expected to run out at {at}"},
  "FilesPanel.files": {"zh": "文件", "en": "Files"},
  "FilesPanel.hideFiles": {"zh": "隐藏文件", "en": "Hide files"},
  "StatusBar.uncommittedFiles": {"zh": "{count} 个文件未提交", "en": "{count} uncommitted {count, plural, one {file} other {files}}"},
  "StatusBar.filesWithUncommitted": {"zh": "文件，{count} 个文件未提交", "en": "Files, {count} uncommitted {count, plural, one {file} other {files}}"},
  "FilesPanel.whichFolders": {"zh": "查看哪份代码", "en": "Which checkout to show"},
  "FilesPanel.followsWhatYouLookAt": {"zh": "当前会话或任务的目录，跟随切换", "en": "The open conversation's or task's folders; follows as you switch"},
  "FilesPanel.pickAProject": {"zh": "选择项目", "en": "Pick a project"},
  "FilesPanel.pickAProjectAbove": {"zh": "在上方选择一个项目来浏览文件。", "en": "Pick a project above to browse its files."},
  "FilesPanel.openAConversationWithAProject": {"zh": "打开一个带项目的会话或任务，即可浏览它的文件。", "en": "Open a conversation or task with a project to browse its files."},
  "FilesPanel.updateCoreToBrowseProjects": {"zh": "当前 core 版本不支持直接浏览项目，请更新后重试。", "en": "This core can't browse a project directly. Update it and try again."},
  "FilesPanel.goToFile": {"zh": "转到文件", "en": "Go to file"},
  "GitPage.close": {"zh": "隐藏 Git", "en": "Hide Git"},
  "GitPage.project": {"zh": "项目", "en": "Project"},
  "GitPage.workspace": {"zh": "工作区", "en": "Working tree"},
  "GitPage.openProject": {"zh": "打开项目", "en": "Open project"},
  "GitPage.refresh": {"zh": "刷新仓库", "en": "Refresh repository"},
  "GitPage.missing": {"zh": "目录不存在", "en": "Directory missing"},
  "GitPage.readOnly": {"zh": "只读规划副本", "en": "Read-only planning checkout"},
  "GitPage.locked": {"zh": "已锁定", "en": "Locked"},
  "GitPage.unsupported": {"zh": "当前 core 不支持 Git 面板，请更新后重试。", "en": "This core does not support the Git panel. Update it and try again."},
  "GitPage.emptyTitle": {"zh": "管理项目的分支与历史", "en": "Manage project branches and history"},
  "GitPage.emptyDescription": {"zh": "打开一个 Git 项目，浏览分支、比较改动，并在工作区之间切换。", "en": "Open a Git project to browse branches, compare changes, and select a working tree."},
  "GitPage.recentBranches": {"zh": "最近使用", "en": "Recent"},
  "GitPage.tags": {"zh": "标签", "en": "Tags"},
  "GitPage.searchRefs": {"zh": "搜索分支和标签", "en": "Search branches and tags"},
  "GitPage.viewOptions": {"zh": "分支视图选项", "en": "Branch view options"},
  "GitPage.expandAll": {"zh": "全部展开", "en": "Expand all"},
  "GitPage.collapseAll": {"zh": "全部折叠", "en": "Collapse all"},
  "GitPage.searchAutoExpands": {"zh": "搜索结果自动展开，清除搜索后可调整折叠状态", "en": "Search results expand automatically. Clear the search to change folding."},
  "GitPage.dismissResult": {"zh": "关闭操作提示", "en": "Dismiss operation result"},
  "GitPage.groupByDirectory": {"zh": "按目录分组", "en": "Group by directory"},
  "GitPage.showRecent": {"zh": "显示最近使用", "en": "Show recent branches"},
  "GitPage.showTags": {"zh": "显示标签", "en": "Show tags"},
  "GitPage.rebaseOnto": {"zh": "将当前分支变基到 {branch}…", "en": "Rebase current branch onto {branch}…"},
  "GitPage.rebaseConfirm": {"zh": "将 {current} 的独有提交重新应用到 {target} 之上。提交 SHA 会变化；已推送的历史可能需要额外处理。本操作不会自动强制推送。", "en": "Replay commits unique to {current} on top of {target}. Commit SHAs will change; published history may need additional handling. This operation never force-pushes."},
  "GitPage.checkoutTag": {"zh": "检出标签（分离 HEAD）…", "en": "Check out tag (detached HEAD)…"},
  "GitPage.copyTag": {"zh": "复制标签名称", "en": "Copy tag name"},
  "GitPage.detachTag": {"zh": "检出标签 {tag} 后将进入分离 HEAD 状态；开始修改前可从此处新建分支。", "en": "Checking out {tag} leaves HEAD detached. Create a branch from it before starting new work."},
  "GitPage.openInGit": {"zh": "在 Git 面板打开", "en": "Open in Git panel"},
  "GitPage.planningReadOnly": {"zh": "这是只读规划副本，仅可浏览历史与比较改动。", "en": "This is a read-only planning checkout. Browse history and compare changes here."},
  "GitPage.taskBound": {"zh": "此工作区已绑定任务分支，切换、重命名、删除和直接变基受限。", "en": "This working tree is bound to a task branch. Task restrictions on checkout, rename, deletion, and direct rebase apply."},
  "GitPage.resizeBranches": {"zh": "调整分支栏宽度", "en": "Resize branches pane"},
  "GitPage.resizeDetails": {"zh": "调整详情栏宽度", "en": "Resize details pane"},
  "GitPage.protected": {"zh": "任务绑定的分支不能执行此操作。", "en": "This operation is unavailable for a task-bound branch."},
  "GitPage.operationInProgress": {"zh": "请先完成或中止当前 Git 操作。", "en": "Finish or abort the current Git operation first."},
  "GitPage.readOnlyReason": {"zh": "只读规划副本不能执行 Git 写操作。", "en": "Git writes are unavailable in a read-only planning checkout."},
  "GitPage.keepTaskBranch": {"zh": "任务工作区必须保留绑定分支。", "en": "A task working tree must stay on its bound branch."},
  "GitPage.branchChanged": {"zh": "当前分支已变化，请刷新后重试。", "en": "The current branch changed. Refresh and try again."},
  "GitPage.commitColumn": {"zh": "提交", "en": "Commit"},
  "GitPage.authorColumn": {"zh": "作者", "en": "Author"},
  "GitPage.dateColumn": {"zh": "日期", "en": "Date"},
  "GitPage.workspaceGone": {"zh": "所选工作区已不存在，请重新选择工作区。", "en": "The selected working tree is no longer available. Select another working tree."},
  "GitPage.newBranchFromTag": {"zh": "从此标签新建分支", "en": "New branch from tag"},
  "AgentProfiles.runningModel": {"zh": "运行模型：{model}", "en": "Running model: {model}"},
  "AgentProfiles.reportedByRunner": {"zh": "运行器报告", "en": "Reported by the runner"},
  "AgentProfiles.runningProviderRoute": {"zh": "运行路由：{provider}", "en": "Reported route: {provider}"},
  "AgentProfiles.selectedModel": {"zh": "选用模型：{model}", "en": "Selected model: {model}"},
  "AgentProfiles.modelNotSpecified": {"zh": "未指定（默认）", "en": "Not specified (default)"},
  "AgentProfiles.selectedProvider": {"zh": "选用服务商：{provider}", "en": "Selected provider: {provider}"},
  "AgentProfiles.selectedRole": {"zh": "角色：{name}", "en": "Role: {name}"},
  "AgentProfiles.delegatedAgent": {"zh": "委派智能体", "en": "Delegated agent"},
  "AgentProfiles.groupLabel": {"zh": "委派 {count} 个智能体", "en": "{count} delegated agents"},
  "AgentProfiles.dispatchedAt": {"zh": "{time} 派发", "en": "Sent {time}"},
  "AgentProfiles.summaryWorking": {"zh": "工作中 {count}", "en": "{count} working"},
  "AgentProfiles.summaryAwaiting": {"zh": "等你 {count}", "en": "{count} need you"},
  "AgentProfiles.summaryDone": {"zh": "完成 {count}", "en": "{count} done"},
  "AgentProfiles.summaryFailed": {"zh": "失败 {count}", "en": "{count} failed"},
  "ConfirmDialog.back": {"zh": "返回", "en": "Go back"},
  "ConfirmDialog.discardAndClose": {"zh": "丢弃并关闭", "en": "Discard and close"},
  "ConfirmDialog.discardAndReload": {"zh": "丢弃并重新载入", "en": "Discard and reload"},
  "ConfirmDialog.stopAndHandOff": {"zh": "停止并交接", "en": "Stop and hand off"},
  "ConfirmDialog.startAnyway": {"zh": "仍要启动", "en": "Start anyway"},
  "ConfirmDialog.clearAndRestart": {"zh": "清空并重新开始", "en": "Clear and start over"},
  "ConfirmDialog.removeMember": {"zh": "移出讨论", "en": "Remove"},
  "WorktreeManager.cleaningProgress": {"zh": "正在清理 {done}/{total}", "en": "Cleaning {done}/{total}"},
  "WorktreeManager.cleaningRow": {"zh": "正在清理…", "en": "Cleaning…"},
  "WorktreeManager.cleanedRow": {"zh": "已清理", "en": "Cleaned"},
  "WorktreeManager.notCleaned": {"zh": "未清理：{reason}", "en": "Not cleaned: {reason}"},
  "WorktreeManager.freed": {"zh": "已释放 {size}", "en": "Freed {size}"},
  "ConversationActions.archiveThisConversationWithItsWorktree": {"zh": "归档这条会话？归档后它的 worktree 不再使用；勾选下方选项可同时清理，已清理的 worktree 在取消归档时会从分支重新建好。", "en": "Archive this conversation? Its worktree is no longer needed; clean it below if you like, and a cleaned worktree is laid out again from its branch when you unarchive."},
  "ConversationActions.deleteThisConversationWithItsWorktree": {"zh": "删除这条会话及其聊天记录？项目目录会保留，不会改动其中的文件。", "en": "Delete this conversation and its chat history? Project directories and their files will be kept."},
  "ConversationActions.alsoCleanItsWorktree": {"zh": "同时清理它的 worktree（分支和提交都保留）", "en": "Also clean up its worktree (its branch and commits stay)"},
  "ConversationActions.alsoDeletesItsDelegates": {"zh": "它委派出去的 {count} 个会话也会一起删除。", "en": "The {count} conversations it delegated to are deleted with it."},
  "labels.conversationInUseArchiveOrDeleteBeforeCleaning": {"zh": "会话还在使用，归档或删除会话后才能清理它的 worktree", "en": "The conversation is still in use. Archive or delete it before cleaning its worktree"},
  "BranchHolder.heldByArchivedConversationCleanable": {"zh": "「{branch}」仍被已归档会话「{title}」的 worktree 占用。清理那个 worktree 就能释放这个分支，分支和提交都保留，之后取出那个会话会重新建好。", "en": "{branch} is still checked out in the worktree of archived “{title}”. Cleaning up that worktree frees the branch; the branch and its commits stay, and unarchiving the conversation lays it out again."},
  "BranchHolder.cleanAndSwitch": {"zh": "清理那个 worktree 并切换", "en": "Clean up that worktree and switch"},
  "PullRequest.create": {"zh": "创建 PR", "en": "Create PR"},
  "PullRequest.view": {"zh": "查看 PR", "en": "View PR"},
  "PullRequest.viewNumber": {"zh": "查看 PR #{number}", "en": "View PR #{number}"},
  "PullRequest.refresh": {"zh": "刷新 PR 状态", "en": "Refresh PR status"},
  "PullRequest.unlinkItem": {"zh": "{value1}移除 PR 关联{value2}", "en": "{value1}Remove PR link{value2}"},
  "PullRequest.unlinkNote": {"zh": "不再按分支自动关联", "en": "No longer attached by branch"},
  "PullRequest.unavailable": {"zh": "这个 core 不支持 PR", "en": "This core does not support pull requests"},
  "PullRequest.state.draft": {"zh": "草稿", "en": "Draft"},
  "PullRequest.state.open": {"zh": "开放", "en": "Open"},
  "PullRequest.state.merged": {"zh": "已合并", "en": "Merged"},
  "PullRequest.state.closed": {"zh": "已关闭", "en": "Closed"},
  "PullRequest.checks.success": {"zh": "检查通过", "en": "Checks passed"},
  "PullRequest.checks.failure": {"zh": "检查失败", "en": "Checks failed"},
  "PullRequest.checks.running": {"zh": "检查进行中", "en": "Checks running"},
  "PullRequest.checking": {"zh": "正在检查分支…", "en": "Checking the branch…"},
  "PullRequest.base": {"zh": "合入的分支", "en": "Base branch"},
  "PullRequest.loadingBranches": {"zh": "正在读取远端分支…", "en": "Loading remote branches…"},
  "PullRequest.branchesFailed": {"zh": "未能读取远端分支，请重试。", "en": "Could not load remote branches. Try again."},
  "PullRequest.refreshBranches": {"zh": "刷新分支", "en": "Refresh branches"},
  "PullRequest.titleField": {"zh": "标题", "en": "Title"},
  "PullRequest.body": {"zh": "说明", "en": "Description"},
  "PullRequest.drafting": {"zh": "正在拟标题和说明…", "en": "Drafting a title and description…"},
  "PullRequest.draftFailed": {"zh": "没能拟出标题和说明，请自己写。", "en": "Could not draft a title and description; write your own."},
  "PullRequest.draftedBy": {"zh": "由 {model} 拟写，可以改", "en": "Drafted by {model}; edit as you like"},
  "PullRequest.willPush": {"zh": "会先推送到 origin", "en": "Pushed to origin first"},
  "PullRequest.draftPr": {"zh": "创建为草稿", "en": "Create as draft"},
  "PullRequest.creating": {"zh": "正在创建…", "en": "Creating…"},
  "PullRequest.blocker.notGithub": {"zh": "这个项目的 origin 不在 GitHub 上", "en": "The project's origin is not on GitHub"},
  "PullRequest.blocker.detachedHead": {"zh": "worktree 没有检出分支", "en": "The worktree has no branch checked out"},
  "PullRequest.blocker.auth": {"zh": "这台电脑上没有 GitHub 凭据：登录 gh，或在 设置 → 集成 → GitHub 登录", "en": "No GitHub credential on this machine: sign in with gh, or in Settings → Integrations → GitHub"},
  "PullRequest.blocker.headIsDefault": {"zh": "分支就是仓库的默认分支", "en": "The branch is the repository's default branch"},
  "PullRequest.blocker.existingPr": {"zh": "这个分支已经有 PR。", "en": "The branch already has a pull request."},
  "PullRequest.blocker.dirty": {"zh": "有未提交的改动，先在检查器的「分支」页提交", "en": "There are uncommitted changes; commit them on the inspector's Branches tab first"},
  "PullRequest.blocker.noCommits": {"zh": "分支上还没有新的提交", "en": "The branch has no new commits"},
  "PullRequest.blocker.baseMissing": {"zh": "起点分支 {base} 不在 origin 上，改为合入 {fallback}。", "en": "The start branch {base} is not on origin; targeting {fallback} instead."},
  "PullRequest.blocker.baseMissingShort": {"zh": "合入的分支不在 origin 上", "en": "The base branch is not on origin"},
  "PullRequest.problem.authFailed": {"zh": "GitHub 不认这个凭据，请重新登录", "en": "GitHub rejected the credential; sign in again"},
  "PullRequest.problem.forbidden": {"zh": "凭据没有这个仓库 PR 的权限", "en": "The credential lacks pull request access to this repository"},
  "PullRequest.problem.notFound": {"zh": "GitHub 上没有这个仓库，或凭据看不到它", "en": "The repository is not on GitHub, or the credential cannot see it"},
  "PullRequest.problem.rateLimited": {"zh": "GitHub 的请求额度用完了，稍后再试", "en": "GitHub's rate limit is spent; try again later"},
  "PullRequest.problem.requestFailed": {"zh": "连不上 GitHub", "en": "Cannot reach GitHub"},
  "PullRequest.tab": {"zh": "PR", "en": "PR"},
  "PullRequest.none": {"zh": "这个任务还没有 PR", "en": "This task has no pull request yet"},
  "PullRequest.mergeable.conflicting": {"zh": "与 {base} 有冲突", "en": "Conflicts with {base}"},
  "PullRequest.mergeable.mergeable": {"zh": "可以合并", "en": "Can be merged"},
  "PullRequest.refreshing": {"zh": "正在刷新…", "en": "Refreshing…"},
  "PullRequest.fetchedAt": {"zh": "{time}更新", "en": "Updated {time}"},
  "PullRequest.refreshNow": {"zh": "刷新", "en": "Refresh"},
  "PullRequest.checksHeading": {"zh": "检查", "en": "Checks"},
  "PullRequest.noChecks": {"zh": "还没有检查", "en": "No checks yet"},
  "PullRequest.checks.failedOne": {"zh": "失败", "en": "Failed"},
  "PullRequest.handoffChecks": {"zh": "交给 Agent 修", "en": "Hand to agent to fix"},
  "PullRequest.handoffChecksCount": {"zh": "交给 Agent 修（{count}）", "en": "Hand to agent to fix ({count})"},
  "PullRequest.unpushed": {"zh": "分支上有 {count} 个提交还没推送，PR 里看不到", "en": "{count} {count, plural, one {commit} other {commits}} on the branch not pushed yet; the PR does not have them"},
  "PullRequest.push": {"zh": "推送", "en": "Push"},
  "PullRequest.pushing": {"zh": "正在推送…", "en": "Pushing…"},
  "PullRequest.reviewsHeading": {"zh": "评审", "en": "Reviews"},
  "PullRequest.noReviews": {"zh": "还没有评审意见", "en": "No review comments yet"},
  "PullRequest.handoffReviews": {"zh": "交给 Agent 改", "en": "Hand to agent to address"},
  "PullRequest.handoffReviewsCount": {"zh": "交给 Agent 改（{count}）", "en": "Hand to agent to address ({count})"},
  "PullRequest.reviewer": {"zh": "评审者", "en": "Reviewer"},
  "PullRequest.review.approved": {"zh": "已批准", "en": "Approved"},
  "PullRequest.review.changesRequested": {"zh": "要求修改", "en": "Changes requested"},
  "PullRequest.review.commented": {"zh": "评论", "en": "Commented"},
  "PullRequest.notice.checksFailed": {"zh": "PR #{number} 的检查失败", "en": "Checks failed on PR #{number}"},
  "PullRequest.notice.changesRequested": {"zh": "{author} 要求修改 PR #{number}", "en": "{author} requested changes on PR #{number}"},
  "PullRequest.notice.merged": {"zh": "PR #{number} 已合并", "en": "PR #{number} was merged"},
  "PullRequest.mergedHint": {"zh": "PR 已合并，可以接受了", "en": "The PR is merged; ready to accept"},
  "PullRequest.worktreeMerged": {"zh": "PR #{number} 已合并", "en": "PR #{number} merged"},
  "PullRequest.merge": {"zh": "合并", "en": "Merge"},
  "PullRequest.merging": {"zh": "正在合并…", "en": "Merging…"},
  "PullRequest.mergeMethodLabel": {"zh": "合并方式", "en": "Merge method"},
  "PullRequest.mergeMethod.squash": {"zh": "Squash 合并", "en": "Squash and merge"},
  "PullRequest.mergeMethod.merge": {"zh": "合并提交", "en": "Merge commit"},
  "PullRequest.mergeMethod.rebase": {"zh": "变基合并", "en": "Rebase and merge"},
  "PullRequest.mergeConfirm": {"zh": "把 PR #{number} 以「{method}」合入 {base}？远端分支会保留。", "en": "Merge PR #{number} into {base} with “{method}”? The remote branch stays."},
  "PullRequest.cutLooseOpen": {"zh": "这个分支在 GitHub 上还有一个开着的 PR，你移除过它的关联，GitHub 不让同一个分支再开一个。先在 GitHub 上关掉它再创建", "en": "The branch still has an open PR on GitHub, one you removed the link to, and GitHub allows one per branch. Close it on GitHub first, then create"},
  "antumiTools.pullRequestStatus": {"zh": "查看 PR 状态", "en": "Check PR status"},
  "antumiTools.pullRequestCreate": {"zh": "创建 PR", "en": "Create PR"},
  "labels.channelWecomDuplicate": {"zh": "此企业微信机器人已绑定其他接入。", "en": "This WeCom bot is already bound to another connection."},
  "AgentChannels.connectorStartFailed": {"zh": "此接入启动失败。", "en": "This connection failed to start."},
  "AgentChannels.deliveryTimeout": {"zh": "发送超时，结果未确认。", "en": "Sending timed out and delivery is unconfirmed."},
  "AgentChannels.deliveryUnconfirmed": {"zh": "平台未确认是否收到消息。", "en": "The platform did not confirm receipt."},
  "AgentChannels.deliveryRefused": {"zh": "平台拒绝发送此消息。", "en": "The platform refused this message."},
  "AgentChannels.deliveryRateLimited": {"zh": "平台限制了发送频率。", "en": "The platform limited the sending rate."},
  "AgentChannels.deliveryOffline": {"zh": "平台连接不可用。", "en": "The platform connection is unavailable."},
  "AgentChannels.deliveryNoToken": {"zh": "未能取得用于发送的访问令牌。", "en": "The access token required to send was unavailable."},
  "labels.channelManaged": {"zh": "这个会话在回答聊天平台上的提问，只能查看、停止或删除。", "en": "This conversation answers a chat platform. It can only be read, stopped or deleted."},
  "labels.profileHasChannels": {"zh": "先移除这个智能体的聊天平台接入。", "en": "Remove this agent's chat platforms first."},
  "labels.agentReadOnlyUnsupported": { "zh": "不支持只读，请更换智能体。", "en": "This agent does not support read-only mode. Choose an agent that supports it." },
  "labels.agentNoLockdown": {"zh": "这个外部智能体还不能接入聊天平台。", "en": "This external agent cannot be put on a chat platform yet."},
  "labels.channelsUnavailable": {"zh": "这个 core 不支持聊天平台。", "en": "This core has no chat platforms."},
  "labels.channelProjectNotRecent": {"zh": "只能选最近用过的项目", "en": "Only recent projects can be picked"},
  "labels.channelCredentialInvalid": {"zh": "token 填错了位置，或者不是这种 token", "en": "A token is in the wrong field, or is not of this kind"},
  "labels.channelNotFound": {"zh": "这个聊天平台接入已经不在了。", "en": "This channel no longer exists."},
  "AgentProfiles.sectionIdentity": {"zh": "它是谁", "en": "Who it is"},
  "AgentProfiles.sectionRuntime": {"zh": "怎么运行", "en": "How it runs"},
  "AgentProfiles.sectionTools": {"zh": "可以用什么", "en": "What it may use"},
  "labels.profileForChannels": {"zh": "这个智能体只在聊天平台上回答，不能用在会话、委派或团队里。", "en": "This agent answers only on chat platforms and cannot be used in conversations, delegations or teams."},
  "labels.profileNotForChannels": {"zh": "先把这个智能体设成「接到聊天平台」并保存。", "en": "Set this agent to “On a chat platform” and save it first."},
  "ConversationActions.deleteConversations": {"zh": "删除这 {count} 条会话及其聊天记录？项目目录或 Curia 托管目录都会保留，不会改动其中的文件。", "en": "Delete these {count} {count, plural, one {conversation} other {conversations}} and their chat history? Project and Curia-managed directories and their files will be kept."},
  "ConversationActions.alsoCleanTheirWorktrees": {"zh": "同时清理它们的 {count} 个 worktree", "en": "Also clean their {count} {count, plural, one {worktree} other {worktrees}}"},
  "desktopBridge.putDroppedFailed": {"zh": "没能把文件放到服务器上。", "en": "Could not put the file on the server."},
  "ServerFolder.title": {"zh": "选择服务器上的文件夹", "en": "Choose a folder on the server"},
  "ServerFolder.titleFile": {"zh": "选择服务器上的文件", "en": "Choose a file on the server"},
  "ServerFolder.up": {"zh": "上一级", "en": "Up one level"},
  "ServerFolder.home": {"zh": "主目录", "en": "Home folder"},
  "ServerFolder.path": {"zh": "路径", "en": "Path"},
  "ServerFolder.loading": {"zh": "正在读取…", "en": "Loading…"},
  "ServerFolder.empty": {"zh": "这里没有文件夹。", "en": "No folders here."},
  "ServerFolder.unreadable": {"zh": "读不了这个文件夹：{detail}", "en": "This folder could not be read: {detail}"},
  "ServerFolder.truncated": {"zh": "只列出了前 5000 项。", "en": "Only the first 5,000 items are listed."},
  "ServerFolder.hidden": {"zh": "显示隐藏项", "en": "Show hidden items"},
  "ServerFolder.choose": {"zh": "选择此文件夹", "en": "Choose this folder"},
  "ServerFolder.chooseFile": {"zh": "选择", "en": "Choose"},
  "BackendLocation.title": {"zh": "运行位置", "en": "Runtime location"},
  "BackendLocation.description": {"zh": "切换后重启并加载目标环境的数据。", "en": "Restart and load data from the selected environment."},
  "BackendLocation.choose": {"zh": "切换位置", "en": "Switch location"},
  "BackendLocation.chooseDescription": {"zh": "WSL 2 需安装所用智能体。", "en": "WSL 2 requires the selected agent."},
  "BackendLocation.localDescription": {"zh": "这台电脑上的项目和 Agent", "en": "Projects and Agents on this computer"},
  "BackendLocation.distroDefault": {"zh": "默认发行版", "en": "Default distro"},
  "BackendLocation.distroWsl1": {"zh": "WSL 1，要转成 WSL 2 才能选", "en": "WSL 1; convert it to WSL 2 to choose it"},
  "BackendLocation.distroMissing": {"zh": "找不到这个发行版", "en": "Distro not found"},
  "BackendLocation.running": {"zh": "当前运行在", "en": "Currently running on"},
  "BackendLocation.fellBack": {"zh": "「{distro}」启动失败，当前使用本机后端。", "en": "Could not start {distro}. Using the local backend."},
  "BackendLocation.unlisted": {"zh": "没能从 wsl.exe 读到发行版列表。", "en": "Could not get the list of distros from wsl.exe."},
  "BackendLocation.noDistros": {"zh": "未检测到 WSL 发行版。安装后重新检测。", "en": "No WSL distributions found. Install one and check again."},
  "BackendLocation.recheck": {"zh": "重新检测", "en": "Check again"},
  "BackendLocation.rechecking": {"zh": "正在检测…", "en": "Checking…"},
  "BackendLocation.confirmLocal": {"zh": "把后端换到本机？", "en": "Move the backend to this machine?"},
  "BackendLocation.confirmWsl": {"zh": "把后端换到 WSL 里的「{distro}」？", "en": "Move the backend to {distro} in WSL?"},
  "BackendLocation.confirmBody": {"zh": "Curia 将重启。各运行位置的会话、任务和设置独立保留。", "en": "Curia will restart. Chats, tasks and settings remain separate for each location."},
  "BackendLocation.confirmAction": {"zh": "切换并重启", "en": "Switch and restart"},
  "BackendLocation.restarting": {"zh": "正在重启…", "en": "Restarting…"},
  "BackendLocation.switchFailed": {"zh": "没能保存这个选择，请再试一次。", "en": "Could not save the choice. Try again."},
  "BackendLocation.notYet": {"zh": "WSL 暂不支持局域网手机直连和保持唤醒。", "en": "WSL does not yet support direct LAN phone access or keep-awake."},
  "BackendLocation.restart": {"zh": "重启 Curia 再试", "en": "Restart Curia and retry"},
  "BackendLocation.newerBackend": {"zh": "后端版本 {version} 较新，请更新 Curia。", "en": "Backend {version} is newer. Update Curia."},
  "BackendLocation.problemWslUnavailable": {"zh": "这台电脑没有装 WSL。", "en": "WSL is not installed on this computer."},
  "BackendLocation.problemWslUnavailableFix": {"zh": "在管理员 PowerShell 执行命令，重启后重试。", "en": "Run the command in an elevated PowerShell, then restart."},
  "BackendLocation.problemWslUnknown": {"zh": "wsl.exe 没有回答，不知道「{distro}」的情况。", "en": "wsl.exe did not answer, so nothing is known about {distro}."},
  "BackendLocation.problemWslUnknownFix": {"zh": "重启后重试。WSL 输出：", "en": "Restart and try again. WSL output:"},
  "BackendLocation.problemDistroMissing": {"zh": "找不到发行版「{distro}」。", "en": "The distro {distro} is not there."},
  "BackendLocation.problemDistroMissingFix": {"zh": "选择其他发行版或本机。", "en": "Choose another distribution or local."},
  "BackendLocation.problemWsl1": {"zh": "「{distro}」是 WSL 1 的发行版。", "en": "{distro} runs on WSL 1."},
  "BackendLocation.problemWsl1Fix": {"zh": "转成 WSL 2 后重启 Curia。", "en": "Convert to WSL 2 and restart Curia."},
  "BackendLocation.problemArch": {"zh": "「{distro}」是 {arch} 的发行版，目前只支持 x64。", "en": "{distro} is an {arch} distro; only x64 is supported for now."},
  "BackendLocation.problemLogin": {"zh": "「{distro}」的登录 shell 没有回应。", "en": "The login shell of {distro} did not answer."},
  "BackendLocation.problemLoginFix": {"zh": "检查登录 shell 的 PATH 后重启。", "en": "Check the login shell PATH, then restart."},
  "BackendLocation.problemNodeMissing": {"zh": "「{distro}」里找不到 Node。", "en": "Node was not found in {distro}."},
  "BackendLocation.problemNodeOld": {"zh": "「{distro}」里的 Node 是 {version}，需要 24 以上。", "en": "Node in {distro} is {version}; 24 or later is needed."},
  "BackendLocation.problemNodeFound": {"zh": "找到的是 {path}。", "en": "Found at {path}."},
  "BackendLocation.problemNodeFix": {"zh": "将 Node 24 或更新版本设为登录 shell 的默认版本。", "en": "Set Node 24 or newer as the login shell default."},
  "BackendLocation.problemNodeNvm": {"zh": "用 nvm 的：", "en": "With nvm:"},
  "BackendLocation.problemNodeApt": {"zh": "没有 nvm（Ubuntu、Debian）：", "en": "Without nvm (Ubuntu, Debian):"},
  "BackendLocation.problemNodeDownload": {"zh": "没能在「{distro}」里装好 Node 24。", "en": "Could not set up Node 24 in {distro}."},
  "BackendLocation.problemNodeDownloadSsh": {"zh": "没能在「{host}」上装好 Node 24。", "en": "Could not set up Node 24 on {host}."},
  "BackendLocation.problemNodeDownloadFix": {"zh": "自动安装失败。可手动安装 Node 24 后重试。", "en": "Automatic installation failed. Install Node 24 and retry."},
  "BackendLocation.problemInstall": {"zh": "没能把后端装进「{distro}」。", "en": "Could not install the backend in {distro}."},
  "BackendLocation.problemPty": {"zh": "「{distro}」的系统库太旧。", "en": "The system libraries in {distro} are too old."},
  "BackendLocation.problemPtyFix": {"zh": "需 Ubuntu 20.04 或更新的系统库。", "en": "Requires system libraries from Ubuntu 20.04 or newer."},
  "BackendLocation.problemPtyLoad": {"zh": "「{distro}」里的后端没能加载终端组件。", "en": "The backend in {distro} could not load its terminal component."},
  "BackendLocation.problemPtyLoadFix": {"zh": "更新 Curia 后重试。", "en": "Update Curia and retry."},
  "BackendLocation.problemStart": {"zh": "「{distro}」里的后端没能启动。", "en": "The backend in {distro} did not start."},
  "BackendLocation.problemStartFix": {"zh": "完整日志在发行版里的 {log}。", "en": "The full log is in {log} inside the distro."},
  "BackendLocation.chooseDescriptionSsh": {"zh": "SSH 需免密登录，服务器需安装所用智能体。", "en": "SSH needs passwordless login; the server needs the selected agent."},
  "BackendLocation.sshOption": {"zh": "远程服务器（SSH）…", "en": "Remote server (SSH)…"},
  "BackendLocation.sshOptionDescription": {"zh": "在一台 Linux 服务器上运行，用 ssh 连接", "en": "Run on a Linux server, reached with ssh"},
  "BackendLocation.sshHost": {"zh": "服务器", "en": "Server"},
  "BackendLocation.sshHostDescription": {"zh": "user@host 或 SSH 配置中的别名。", "en": "user@host or an SSH config alias."},
  "BackendLocation.sshHostInvalid": {"zh": "不能有空格，也不能以 - 开头。", "en": "No spaces, and it cannot start with -."},
  "BackendLocation.sshConnect": {"zh": "连接并重启", "en": "Connect and restart"},
  "BackendLocation.confirmSsh": {"zh": "把后端换到服务器「{host}」？", "en": "Move the backend to the server {host}?"},
  "BackendLocation.fellBackSsh": {"zh": "「{host}」启动失败，当前使用本机后端。", "en": "Could not start {host}. Using the local backend."},
  "BackendLocation.notYetSsh": {"zh": "后端在服务器上时，无法保持这台电脑唤醒；手机可通过局域网、Tailscale、自有中转或 Curia 桥连接。", "en": "With the backend on a server, this computer cannot be kept awake; phones can connect over the local network, Tailscale, your own relay, or Curia bridge."},
  "BackendLocation.problemSshUnavailable": {"zh": "这台电脑上找不到 ssh。", "en": "No ssh client was found on this computer."},
  "BackendLocation.problemSshUnavailableFix": {"zh": "安装 Windows OpenSSH 客户端后重启。", "en": "Install Windows OpenSSH Client and restart."},
  "BackendLocation.problemSshHostKey": {"zh": "还没有确认过「{host}」的主机密钥，或者它变了。", "en": "The host key of {host} has not been accepted yet, or it changed."},
  "BackendLocation.problemSshHostKeyFix": {"zh": "先核对服务器主机密钥，再重新连接。SSH 输出：", "en": "Verify the host key before reconnecting. SSH output:"},
  "BackendLocation.problemSshAuth": {"zh": "登录「{host}」要输入密码或口令。", "en": "Logging in to {host} asks for a password or passphrase."},
  "BackendLocation.problemSshAuthFix": {"zh": "检查 SSH 密钥或 ssh-agent（ssh-add）。需免密码登录。", "en": "Check the SSH key or ssh-agent (ssh-add). Noninteractive login is required."},
  "BackendLocation.problemSshUnreachable": {"zh": "连不上「{host}」。", "en": "Could not connect to {host}."},
  "BackendLocation.problemSshUnreachableFix": {"zh": "检查地址、网络及 SSH 配置。", "en": "Check network, address and SSH configuration."},
  "BackendLocation.problemOs": {"zh": "「{host}」运行的是 {os}，后端只能运行在 Linux 上。", "en": "{host} runs {os}; the backend runs on Linux only."},
  "BackendLocation.problemArchSsh": {"zh": "「{host}」是 {arch}，后端只有 x86_64 和 aarch64 的。", "en": "{host} is {arch}; the backend is built for x86_64 and aarch64 only."},
  "BackendLocation.problemLinger": {"zh": "「{host}」会在 ssh 断开时结束你的所有进程。", "en": "{host} ends all your processes when ssh disconnects."},
  "BackendLocation.problemLingerFix": {"zh": "开启用户 linger 后重试。", "en": "Enable user linger and retry."},
  "BackendLocation.problemLoginSsh": {"zh": "「{host}」的登录 shell 没有回应。", "en": "The login shell on {host} did not answer."},
  "BackendLocation.problemLoginSshFix": {"zh": "检查远端登录 shell 的 PATH 后重启。", "en": "Check the remote login shell PATH, then restart."},
  "BackendLocation.problemNodeMissingSsh": {"zh": "「{host}」上找不到 Node。", "en": "Node was not found on {host}."},
  "BackendLocation.problemNodeOldSsh": {"zh": "「{host}」上的 Node 是 {version}，需要 24 以上。", "en": "Node on {host} is {version}; 24 or later is needed."},
  "BackendLocation.problemNodeFixSsh": {"zh": "将远端 Node 24 或更新版本设为默认。", "en": "Set Node 24 or newer as the remote default."},
  "BackendLocation.problemInstallSsh": {"zh": "没能把后端装到「{host}」上。", "en": "Could not install the backend on {host}."},
  "BackendLocation.problemPtySsh": {"zh": "「{host}」的系统库太旧。", "en": "The system libraries on {host} are too old."},
  "BackendLocation.problemPtySshFix": {"zh": "需 Ubuntu 20.04 或更新的 libc / C++ 系统库。", "en": "Requires libc / C++ system libraries from Ubuntu 20.04 or newer."},
  "BackendLocation.problemPtyLoadSsh": {"zh": "「{host}」上的后端没能加载终端组件。", "en": "The backend on {host} could not load its terminal component."},
  "BackendLocation.problemStartSsh": {"zh": "「{host}」上的后端没能启动。", "en": "The backend on {host} did not start."},
  "BackendLocation.problemStartSshFix": {"zh": "完整日志在服务器上的 {log}。", "en": "The full log is in {log} on the server."},
  "BackendLocation.local": {"zh": "本机", "en": "This machine"},
  "BackendLocation.wsl": {"zh": "WSL 里的 {distro}", "en": "{distro} in WSL"},
  "BackendLocation.notice": {"zh": "「{distro}」里的后端没能启动，现在显示的是本机的任务和会话。", "en": "The backend in {distro} did not start; this machine's tasks and conversations are shown instead."},
  "BackendLocation.dismiss": {"zh": "关闭提示", "en": "Dismiss"},
  "BackendLocation.ssh": {"zh": "服务器 {host}", "en": "{host} over SSH"},
  "ProjectPlace.wsl": {"zh": "WSL {distro}", "en": "WSL {distro}"},
  "ProjectPlace.ssh": {"zh": "服务器 {host}", "en": "{host} over SSH"},
  "BackendLocation.noticeSsh": {"zh": "服务器「{host}」上的后端没能启动，现在显示的是本机的任务和会话。", "en": "The backend on {host} did not start; this machine's tasks and conversations are shown instead."},
  "Updates.title": {"zh": "可用更新", "en": "Available updates"},
  "Updates.settings": {"zh": "更新设置", "en": "Update settings"},
  "Updates.availableCount": {"zh": "有 {count} 项更新", "en": "{count} {count, plural, one {update} other {updates}} available"},
  "Updates.none": {"zh": "已没有待处理的更新。", "en": "No updates remaining."},
  "Updates.checkFailed": {"zh": "检查更新失败", "en": "Could not check for updates"},
  "Updates.agentInUse": {"zh": "使用中，空闲后可升级", "en": "In use; upgrade when idle"},
  "Updates.ignoreAgentVersion": {"zh": "忽略此版本", "en": "Skip this version"},
  "Updates.backendAgents": {"zh": "升级当前连接后端上的 Agent。", "en": "Updates agents on the connected backend."},
  "Updates.upgradeInstructions": {"zh": "查看升级方式", "en": "How to upgrade"},
  "Updates.badge": {"zh": "{count} 项可用更新", "en": "{count} {count, plural, one {update} other {updates}} available"},
  "CloseConfirm.title": {"zh": "关闭 Curia", "en": "Close Curia"},
  "CloseConfirm.description": {"zh": "最小化到托盘保留通知和浏览器；直接退出只关窗口，后台 Agent 继续运行。", "en": "Minimize to tray keeps notifications and the browser; Quit only closes the window — running agents keep going."},
  "CloseConfirm.remember": {"zh": "记住我的选择", "en": "Remember my choice"},
  "CloseConfirm.cancel": {"zh": "取消", "en": "Cancel"},
  "CloseConfirm.quit": {"zh": "直接退出", "en": "Quit"},
  "CloseConfirm.minimizeToTray": {"zh": "最小化到托盘", "en": "Minimize to tray"},
  "labels.invalidProxyUrl": {"zh": "代理地址无效，例如 http://127.0.0.1:7897。", "en": "Invalid proxy address. Enter a valid URL such as http://127.0.0.1:7897."},
  "labels.unsupportedProxyProtocol": {"zh": "不支持此代理协议，请使用 HTTP、HTTPS 或 SOCKS5。", "en": "Unsupported proxy protocol. Use an HTTP, HTTPS, or SOCKS5 address."},
  "labels.agentProxyUnavailable": {"zh": "当前后台不支持 CLI 代理管理。", "en": "The connected Curia Core does not support local CLI proxy management."},
  "AgentProxy.title": {"zh": "代理", "en": "Proxy"},
  "AgentProxy.disconnected": {"zh": "未连接到 Curia Core", "en": "Not connected to Curia Core"},
  "AgentProxy.loading": {"zh": "正在读取代理配置…", "en": "Loading proxy settings…"},
  "AgentProxy.loadingHint": {"zh": "连接工作台后查看和设置代理。", "en": "System proxy detection and per-CLI policies will appear once settings load."},
  "AgentProxy.onServer": {"zh": "当前是远程或 WSL 后端，代理检测及地址均作用于后端主机。", "en": "Connected to a remote or WSL backend: system proxy detection and proxy addresses apply on that backend host, not this desktop."},
  "AgentProxy.globalTitle": {"zh": "全局代理", "en": "Global proxy"},
  "AgentProxy.mode": {"zh": "代理模式", "en": "Proxy mode"},
  "AgentProxy.modeDescription": {"zh": "新会话或重启后生效。", "en": "Applies to new or restarted sessions."},
  "AgentProxy.modeNone": {"zh": "不使用代理", "en": "No proxy"},
  "AgentProxy.modeSystem": {"zh": "跟随系统代理", "en": "Follow system"},
  "AgentProxy.modeManual": {"zh": "手动配置代理", "en": "Manual"},
  "AgentProxy.systemDetected": {"zh": "当前系统代理", "en": "Detected system proxy"},
  "AgentProxy.systemAvailable": {"zh": "已检测到", "en": "Detected"},
  "AgentProxy.systemNotFound": {"zh": "未检测到系统代理", "en": "No system proxy detected"},
  "AgentProxy.systemNotFoundHint": {"zh": "未开启系统代理，或当前平台不支持读取。请启用后刷新，或手动配置。", "en": "No OS proxy is enabled or readable on this host. Enable your system proxy and refresh, or switch to manual configuration."},
  "AgentProxy.systemSourceWindows": {"zh": "来源：Windows 系统代理设置", "en": "Source: Windows Internet Settings"},
  "AgentProxy.systemSourceMac": {"zh": "来源：macOS 系统代理（scutil）", "en": "Source: macOS system proxy (scutil)"},
  "AgentProxy.systemSourceLinux": {"zh": "来源：Linux GNOME 系统代理", "en": "Source: Linux GNOME system proxy"},
  "AgentProxy.systemRefresh": {"zh": "刷新检测", "en": "Refresh"},
  "AgentProxy.systemRefreshing": {"zh": "正在检测…", "en": "Checking…"},
  "AgentProxy.envDetectedNote": {"zh": "检测到代理变量（{summary}）。跟随全局时沿用。", "en": "Proxy variables detected ({summary}); Follow global keeps them."},
  "AgentProxy.address": {"zh": "代理地址", "en": "Proxy address"},
  "AgentProxy.addressDescription": {"zh": "支持 HTTP、HTTPS、SOCKS5，例如 http://127.0.0.1:7897。实际支持取决于 CLI。", "en": "Supports HTTP, HTTPS and SOCKS5, e.g. http://127.0.0.1:7897. Actual support depends on the CLI."},
  "AgentProxy.advanced": {"zh": "高级设置", "en": "Advanced settings"},
  "AgentProxy.advancedDescription": {"zh": "分别配置 HTTP_PROXY、HTTPS_PROXY、ALL_PROXY 与 NO_PROXY。", "en": "Configure HTTP_PROXY, HTTPS_PROXY, ALL_PROXY, and NO_PROXY separately."},
  "AgentProxy.noProxyHint": {"zh": "直连主机或后缀用逗号分隔。本地回环地址（localhost、127.0.0.1、::1）和 OAuth 回调始终直连。", "en": "Comma-separated hosts or suffixes to connect directly. Loopback addresses (localhost, 127.0.0.1, ::1) and OAuth callbacks are always bypassed."},
  "AgentProxy.unsavedChanges": {"zh": "有未保存的手动代理修改", "en": "Unsaved manual proxy changes"},
  "AgentProxy.saved": {"zh": "已保存", "en": "Saved"},
  "AgentProxy.saving": {"zh": "保存中…", "en": "Saving…"},
  "AgentProxy.save": {"zh": "保存配置", "en": "Save"},
  "AgentProxy.reset": {"zh": "还原", "en": "Reset"},
  "AgentProxy.errorInvalidUrl": {"zh": "请输入有效的代理地址（例如 http://127.0.0.1:7897 或 socks5://127.0.0.1:7897）。", "en": "Enter a valid proxy URL (for example http://127.0.0.1:7897 or socks5://127.0.0.1:7897)."},
  "AgentProxy.errorUnsupportedProtocol": {"zh": "仅支持 http://、https://、socks5://、socks5h:// 或 socks:// 协议。", "en": "Only http://, https://, socks5://, socks5h://, and socks:// protocols are supported."},
  "AgentProxy.errorInvalidNoProxy": {"zh": "NO_PROXY 不能包含换行符或控制字符。", "en": "NO_PROXY cannot contain newlines or control characters."},
  "AgentProxy.testTitle": {"zh": "连接测试", "en": "Connection test"},
  "AgentProxy.testDescription": {"zh": "通过 HTTPS 请求测试代理连通性和认证，不发送账号凭据。", "en": "Sends a lightweight HTTPS probe through the configured proxy to check reachability and authentication without sending Agent credentials."},
  "AgentProxy.testButton": {"zh": "测试代理", "en": "Test proxy"},
  "AgentProxy.testing": {"zh": "正在测试…", "en": "Testing…"},
  "AgentProxy.testDisabledNone": {"zh": "不使用代理时无需测试。", "en": "No proxy; no test needed."},
  "AgentProxy.testOk": {"zh": "连接成功", "en": "Connected"},
  "AgentProxy.testOkDetail": {"zh": "经由 {proxy} · HTTP {status} · {latency} ms", "en": "Via {proxy} · HTTP {status} · {latency} ms"},
  "AgentProxy.testFailed": {"zh": "连接失败", "en": "Connection failed"},
  "AgentProxy.testErrNoProxy": {"zh": "没有可测试的代理，请先开启系统代理或填写地址。", "en": "No effective global proxy is configured. Enable a system proxy or enter a manual proxy address first."},
  "AgentProxy.testErrInvalidUrl": {"zh": "代理地址格式无效，请检查后重试。", "en": "Invalid proxy address. Check the URL format and try again."},
  "AgentProxy.testErrUnsupported": {"zh": "当前代理协议不受支持。", "en": "This proxy protocol is not supported."},
  "AgentProxy.testErrAuth": {"zh": "代理认证失败（HTTP 407），请检查用户名和密码。", "en": "Proxy authentication failed (HTTP 407). Check the proxy username and password."},
  "AgentProxy.testErrRefused": {"zh": "连接被拒绝，请检查代理客户端和端口。", "en": "Could not reach the proxy port (connection refused). Check that your proxy app is running on the configured port."},
  "AgentProxy.testErrTimeout": {"zh": "代理请求超时，请检查代理或上游网络。", "en": "Proxy request timed out. Check proxy reachability and upstream network access."},
  "AgentProxy.testErrTls": {"zh": "TLS 证书校验失败，请检查代理或系统根证书。", "en": "TLS certificate verification failed. Check the proxy and trusted CA certificates."},
  "AgentProxy.testErrDns": {"zh": "域名解析失败，请检查代理主机名或 DNS。", "en": "DNS lookup failed. Check the proxy hostname and DNS settings."},
  "AgentProxy.testErrNetwork": {"zh": "代理网络请求失败。", "en": "Proxy network request failed."},
  "AgentProxy.testFailedVia": {"zh": "经由 {proxy} · {latency} ms", "en": "Via {proxy} · {latency} ms"},
  "AgentProxy.cliTitle": {"zh": "CLI 平台代理策略", "en": "Per-CLI proxy policies"},
  "AgentProxy.cliDescription": {"zh": "同一 CLI 的账号和成员共用策略。", "en": "Shared by accounts and members of the same CLI."},
  "AgentProxy.policyFollowGlobal": {"zh": "跟随全局", "en": "Follow global"},
  "AgentProxy.policyUseProxy": {"zh": "使用代理", "en": "Use proxy"},
  "AgentProxy.policyNoProxy": {"zh": "不使用代理", "en": "No proxy"},
  "AgentProxy.warningGlobalUnavailable": {"zh": "全局未配置有效代理", "en": "No valid global proxy"},
  "AgentProxy.warningGlobalUnavailableHint": {"zh": "此 CLI 设为「使用代理」，但全局代理不可用，将直连。请先配置有效的全局代理。", "en": "This CLI uses the proxy, but no valid global proxy is set, so it connects directly. Configure one above."},
  "AgentProxy.hintFollowEnv": {"zh": "优先保留环境已设置的代理变量。", "en": "Keeps inherited proxy variables when present."},
  "AgentProxy.hintFollowGlobal": {"zh": "无环境变量时沿用全局代理。", "en": "Uses the global proxy unless environment variables are set."},
  "AgentProxy.hintUseProxy": {"zh": "强制使用全局代理，忽略环境变量。", "en": "Forces the global proxy, ignoring environment variables."},
  "AgentProxy.hintNoProxy": {"zh": "移除继承的代理环境变量；系统级代理仍生效。", "en": "Strips inherited proxy variables; OS-level proxies still apply."},
  "AgentProxy.notInstalledGroup": {"zh": "未安装的 CLI（{count}）", "en": "Not installed CLIs ({count})"},
  "AgentProxy.notInstalledBadge": {"zh": "未安装", "en": "Not installed"},
  "ProfileEditor.memory": {"zh": "记忆", "en": "Memory"},
  "ProfileEditor.memoryHint": {"zh": "跨会话记住的要求与经验", "en": "What it keeps between conversations"},
  "ProfileEditor.memoryOff": {"zh": "已关闭", "en": "Off"},
  "ProfileEditor.memoryCount": {"zh": "{count} 条", "en": "{count} {count, plural, one {entry} other {entries}}"},
  "ProfileEditor.memoryCountWaiting": {"zh": "{count} 条 · {waiting} 条待确认", "en": "{count} kept · {waiting} to review"},
  "ProfileEditor.memorySaveHint": {"zh": "记忆改动立即生效，无需保存配置。", "en": "Memory changes apply at once, without saving here."},
  "AgentMemories.hint": {"zh": "开启后，它会记下你的长期要求和项目里的经验，之后每次运行都带上。", "en": "When on, it keeps your standing instructions and what it learns about a project, and starts every run with them."},
  "AgentMemories.offNote": {"zh": "记忆已关闭：已有的条目保留，但它运行时读不到，也不会再写入。", "en": "Memory is off: the entries are kept, but it runs without them and writes no new ones."},
  "AgentMemories.review": {"zh": "自动整理", "en": "Auto-review"},
  "AgentMemories.reviewHint": {"zh": "根据你在对话里对它说的话，以及委派交回后你的反馈，提出值得记下的条目，你接受后才生效。由轻量任务的模型来整理。", "en": "Proposes entries from what you tell it in a conversation and your feedback once a delegation comes back. Nothing is used until you accept it. Runs on the model for small jobs."},
  "AgentMemories.quote": {"zh": "依据：「{text}」", "en": "From: “{text}”"},
  "AgentMemories.add": {"zh": "添加记忆", "en": "Add entry"},
  "AgentMemories.clear": {"zh": "清空", "en": "Clear all"},
  "AgentMemories.clearConfirm": {"zh": "清空「{name}」的全部记忆？{count} 条都会删除，待确认的也在内，无法恢复。", "en": "Clear all of {name}’s memory? {count} {count, plural, one {entry} other {entries}}, including any awaiting review, will be deleted for good."},
  "AgentMemories.empty": {"zh": "还没有记忆。它在对话里记下的要求和经验会出现在这里，你也可以自己添加。", "en": "Nothing remembered yet. What it notes in conversations appears here, and you can add entries yourself."},
  "AgentMemories.pending": {"zh": "待确认", "en": "Awaiting review"},
  "AgentMemories.pendingHint": {"zh": "写在没人看着的运行里、它读过外部内容之后，或由自动整理从你说的话里提出。接受前不会被使用。", "en": "Written in a run nobody was watching, after it read outside content, or proposed by auto-review from what you said. Not used until you accept."},
  "AgentMemories.accept": {"zh": "接受", "en": "Accept"},
  "AgentMemories.loadFailed": {"zh": "没能读取记忆：{reason}", "en": "Could not read its memory: {reason}"},
  "AgentMemories.unsavedFirst": {"zh": "这一条还没保存。先保存或取消，再去改别的。", "en": "This entry is not saved yet. Save or cancel it before editing another."},
  "AgentMemories.replaces": {"zh": "接受后替换：{text}", "en": "Accepting replaces: {text}"},
  "AgentMemories.edit": {"zh": "编辑", "en": "Edit"},
  "AgentMemories.remove": {"zh": "删除", "en": "Delete"},
  "AgentMemories.everywhere": {"zh": "通用", "en": "Everywhere"},
  "AgentMemories.everywhereDetail": {"zh": "在任何项目里都带上", "en": "In every project"},
  "AgentMemories.capacity": {"zh": "{used} / {limit} 字", "en": "{used} / {limit} characters"},
  "AgentMemories.capacityNearlyFull": {"zh": "{used} / {limit} 字，快满了", "en": "{used} / {limit} characters, nearly full"},
  "AgentMemories.source": {"zh": "来源会话", "en": "Source conversation"},
  "AgentMemories.sourceGone": {"zh": "来源会话已删除", "en": "The source conversation was deleted"},
  "AgentMemories.text": {"zh": "记忆内容", "en": "Entry"},
  "AgentMemories.placeholder": {"zh": "一句话，例如：提交信息用英文，不超过 72 个字符", "en": "One sentence, e.g. Write commit messages in English, under 72 characters"},
  "AgentMemories.scope": {"zh": "适用范围", "en": "Applies in"},
  "AgentMemories.callKept": {"zh": "记住了 {count} 条", "en": "Remembered {count}"},
  "AgentMemories.callWaiting": {"zh": "{count} 条记忆待确认", "en": "{count} to review"},
  "AgentMemories.callKeptAndWaiting": {"zh": "记住了 {kept} 条，{waiting} 条待确认", "en": "Remembered {kept}, {waiting} to review"},
  "AgentMemories.callOpen": {"zh": "查看它的记忆", "en": "Open its memory"},
  "AgentMemories.leaveNote": {"zh": "给它留一条记忆", "en": "Leave it a note"},
  "AgentMemories.noteLeft": {"zh": "已留下，查看", "en": "Left · view"},
  "AgentMemories.noteTitle": {"zh": "给「{name}」留一条记忆", "en": "Leave {name} a note"},
  "AgentMemories.noteHint": {"zh": "它之后每次开始工作都会带上这一条。写今后也适用的要求，不写这次任务的内容。", "en": "It starts every later run with this. Write what should hold from now on, not this task’s details."},
  "AgentMemories.thisProject": {"zh": "本项目（{name}）", "en": "This project ({name})"},
  "labels.memoryOriginAgent": {"zh": "智能体", "en": "Agent"},
  "labels.memoryOriginUser": {"zh": "你", "en": "You"},
  "labels.memoryOriginCaller": {"zh": "主会话", "en": "Calling conversation"},
  "labels.memoryOriginReview": {"zh": "自动整理", "en": "Auto-review"},
  "labels.memoryFull": {"zh": "记忆已满，请删除或合并旧条目。", "en": "This scope’s memory is full. Delete or merge some entries first."},
  "labels.memoryPendingFull": {"zh": "有 {count} 条记忆待确认，请先处理。", "en": "{count} entries are already awaiting review. Review them first."},
  "labels.memoryTooLong": {"zh": "单条记忆最多 {count} 字，请缩短或拆分。", "en": "An entry holds at most {count} characters. Make it one sentence, or split it."},
  "labels.memorySecret": {"zh": "内容疑似包含密钥或令牌，不能保存。", "en": "This looks like it contains a key or token, which memory does not keep."},
  "labels.memoryOff": {"zh": "这个智能体的记忆已关闭。", "en": "This agent’s memory is off."},
  "labels.memoryNotFound": {"zh": "这条记忆已经不在了。", "en": "This entry is no longer there."},
  "labels.memoryProjectUnreadable": {"zh": "暂时无法读取项目 Git 仓库，不能保存项目记忆。", "en": "Git cannot read this project’s repository right now, so entries for this project cannot be saved."},
  "labels.memoryForgetHeld": {"zh": "本次运行正在使用该记忆，请手动删除。", "en": "An entry in use cannot be deleted from this run. Delete it yourself."},
  "memoryTools.save": {"zh": "存入记忆", "en": "Save to memory"},
  "memoryTools.saved": {"zh": "记住了", "en": "Remembered"},
  "memoryTools.notSaved": {"zh": "没记住", "en": "Not remembered"},
  "memoryTools.forget": {"zh": "删除记忆", "en": "Forget"},
  "memoryTools.forgotten": {"zh": "忘掉了", "en": "Forgot"},
  "memoryTools.notForgotten": {"zh": "没忘掉", "en": "Not forgotten"},
  "memoryTools.note": {"zh": "给智能体留一条记忆", "en": "Leave an agent a note"},
  "memoryTools.noted": {"zh": "给智能体留了一条记忆", "en": "Left an agent a note"},
  "memoryTools.notedFor": {"zh": "给 {name} 留了一条记忆", "en": "Left {name} a note"},
  "memoryTools.notNoted": {"zh": "没留下记忆", "en": "Note not left"},
  "memoryTools.held": {"zh": "记下了，待你确认", "en": "Noted, awaiting your review"},
  "memoryTools.heldApart": {"zh": "单独记下了，待你确认", "en": "Noted on its own, awaiting your review"},
  "memoryTools.heldGone": {"zh": "记下后已删除", "en": "Noted, since deleted"},
  "memoryTools.already": {"zh": "已经记着", "en": "Already remembered"},
  "memoryTools.alreadyApart": {"zh": "已经记着，没有替换", "en": "Already remembered, nothing replaced"},
  "memoryTools.rewritten": {"zh": "改记为", "en": "Now remembers"},
  "memoryTools.savedAnew": {"zh": "记成了新的一条", "en": "Remembered as a new entry"},
  "memoryTools.notedHeld": {"zh": "给智能体留了一条，待你确认", "en": "Left an agent a note, awaiting your review"},
  "memoryTools.notedHeldFor": {"zh": "给 {name} 留了一条，待你确认", "en": "Left {name} a note, awaiting your review"},
  "memoryTools.notedGoneFor": {"zh": "给 {name} 留的一条已删除", "en": "Note left for {name}, since deleted"},
  "memoryTools.notedAlready": {"zh": "智能体已经记着", "en": "The agent already remembers"},
  "memoryTools.notedAlreadyFor": {"zh": "{name} 已经记着", "en": "{name} already remembers"},
  "memoryTools.accepted": {"zh": "已接受", "en": "Accepted"},
  "memoryTools.openMemory": {"zh": "查看记忆", "en": "View memory"},
  "memoryTools.runSaved": {"zh": "记住了 {count} 条", "en": "Remembered {count}"},
  "memoryTools.runForgotten": {"zh": "忘掉了 {count} 条", "en": "forgot {count}"},
  "memoryTools.runNoted": {"zh": "给智能体留了 {count} 条", "en": "left {count} for other agents"},
  "memoryTools.runAlready": {"zh": "{count} 条已经记着", "en": "{count} already remembered"},
  "memoryTools.runGone": {"zh": "{count} 条已删除", "en": "{count} since deleted"},
  "memoryTools.runWaiting": {"zh": "{count} 条待你确认", "en": "{count} awaiting your review"},
  "WechatRemote.title": {"zh": "微信远程", "en": "WeChat remote"},
  "WechatRemote.connection": {"zh": "个人微信", "en": "Personal WeChat"},
  "WechatRemote.usage": {"zh": "保持后端在线。常用命令：/status、/sessions、/use <编号>、/resume、/stop、/help。已停止的普通对话可直接发消息恢复；完全访问模式的对话需先发送 /resume 确认。", "en": "Keep the backend online. Common commands: /status, /sessions, /use <number>, /resume, /stop, /help. Message a stopped conversation to resume it; full access conversations need /resume first."},
  "WechatRemote.account": {"zh": "配对账号", "en": "Account pairing"},
  "WechatRemote.scan": {"zh": "扫码配对", "en": "Pair with QR code"},
  "WechatRemote.qr": {"zh": "微信远程配对二维码", "en": "WeChat remote pairing QR code"},
  "WechatRemote.pin": {"zh": "微信显示的验证码", "en": "Verification code shown in WeChat"},
  "WechatRemote.submitPin": {"zh": "提交验证码", "en": "Submit code"},
  "WechatRemote.conversation": {"zh": "绑定对话", "en": "Bound conversation"},
  "WechatRemote.authorizeDescription": {"zh": "授权后可在微信操作此会话。", "en": "WeChat can operate this conversation after authorization."},
  "WechatRemote.currentDescription": {"zh": "选择并授权当前对话。", "en": "Select and authorize the active chat."},
  "WechatRemote.resumeHint": {"zh": "此对话已停止。在微信直接发消息会自动恢复。", "en": "This conversation is stopped. Messaging it from WeChat will resume it."},
  "WechatRemote.resumeFullAccessHint": {"zh": "此对话已停止，且处于完全访问模式。在微信发送 /resume 确认恢复，或到 Curia 桌面恢复。", "en": "This conversation is stopped in full access. Send /resume in WeChat to confirm resuming, or resume it in Curia on the desktop."},
  "WechatRemote.authorizedConversations": {"zh": "微信可用对话", "en": "Conversations available in WeChat"},
  "WechatRemote.authorizedDescription": {"zh": "/sessions 查看和切换对话。", "en": "Use /sessions to list and switch chats."},
  "WechatRemote.authorizedLimit": {"zh": "已达到 {max} 个对话的授权上限。", "en": "The limit of {max} authorized conversations has been reached."},
  "WechatRemote.addAccess": {"zh": "授权", "en": "Allow access"},
  "WechatRemote.activeConversation": {"zh": "当前绑定", "en": "Currently bound"},
  "WechatRemote.revokeAccess": {"zh": "撤销授权", "en": "Revoke access"},
  "WechatRemote.select": {"zh": "选择一个普通对话", "en": "Choose a conversation"},
  "WechatRemote.noConversations": {"zh": "请先创建一个普通对话", "en": "Create a conversation first"},
  "WechatRemote.untitled": {"zh": "未命名对话", "en": "Untitled conversation"},
  "WechatRemote.authorize": {"zh": "确认授权", "en": "Authorize"},
  "WechatRemote.enabled": {"zh": "启用微信远程", "en": "Enable WeChat remote"},
  "WechatRemote.notifications": {"zh": "微信通知", "en": "WeChat notifications"},
  "WechatRemote.notification.completed": {"zh": "桌面轮次结束", "en": "Desktop turn ends"},
  "WechatRemote.notification.failed": {"zh": "桌面轮次失败", "en": "Desktop turn fails"},
  "WechatRemote.notification.requests": {"zh": "等待审批或回答", "en": "Waiting for approval or an answer"},
  "WechatRemote.remove": {"zh": "解除配对", "en": "Unpair"},
  "WechatRemote.removeConfirm": {"zh": "解除配对后，微信将失去对所有已授权对话的访问权限。", "en": "Unpairing removes WeChat access to all authorized conversations."},
  "WechatRemote.state.off": {"zh": "已关闭", "en": "Off"},
  "WechatRemote.state.pairing": {"zh": "请用微信扫码", "en": "Scan with WeChat"},
  "WechatRemote.state.pin": {"zh": "等待输入验证码", "en": "Verification code required"},
  "WechatRemote.state.confirm": {"zh": "等待桌面授权", "en": "Waiting for desktop authorization"},
  "WechatRemote.state.connecting": {"zh": "正在连接", "en": "Connecting"},
  "WechatRemote.state.waiting": {"zh": "等待微信消息", "en": "Waiting for a WeChat message"},
  "WechatRemote.state.ready": {"zh": "已就绪", "en": "Ready"},
  "WechatRemote.state.reauth": {"zh": "需要重新扫码", "en": "Pair again to reconnect"},
  "WechatRemote.state.error": {"zh": "连接失败", "en": "Connection failed"},
  "WechatRemote.error.network": {"zh": "连接失败，请检查网络后重试", "en": "Connection failed. Check your network and retry."},
  "WechatRemote.error.protocol": {"zh": "未能识别微信的连接响应，请重新扫码", "en": "Unrecognized WeChat response. Pair again."},
  "WechatRemote.error.expired": {"zh": "扫码已过期，请重新配对", "en": "The QR code expired. Start pairing again."},
  "WechatRemote.error.already-bound": {"zh": "微信未签发新凭据，请检查之前的绑定", "en": "WeChat issued no new credentials. Check any existing binding."},
  "WechatRemote.error.limited": {"zh": "微信暂时限制了请求，稍后重试", "en": "WeChat is rate limiting requests. Try again shortly."},
  "WechatRemote.error.rejected": {"zh": "微信拒绝了请求，请重新扫码", "en": "WeChat rejected the request. Pair again."},
  "MobileSettings.title": {"zh": "手机", "en": "Phone"},
  "MobileSettings.description": {"zh": "从 Curia 手机 App 或个人微信访问此电脑上的会话。", "en": "Access conversations on this computer from the Curia mobile app or personal WeChat."},
  "MobileSettings.loading": {"zh": "正在读取…", "en": "Loading…"},
  "MobileSettings.allow": {"zh": "允许手机连接", "en": "Allow phones to connect"},
  "MobileSettings.state": {"zh": "状态", "en": "Status"},
  "MobileSettings.addresses": {"zh": "手机会尝试这些地址：{addresses}", "en": "Phones try these addresses: {addresses}"},
  "MobileSettings.noAddresses": {"zh": "未找到直连地址。", "en": "No direct address found."},
  "MobileSettings.running": {"zh": "正在监听端口 {port}", "en": "Listening on port {port}"},
  "MobileSettings.starting": {"zh": "正在启动…", "en": "Starting…"},
  "MobileSettings.portInUse": {"zh": "端口 {port} 被占用，请换一个端口", "en": "Port {port} is in use. Pick another port."},
  "MobileSettings.failed": {"zh": "启动失败：{error}", "en": "Could not start: {error}"},
  "MobileSettings.off": {"zh": "已关闭", "en": "Off"},
  "MobileSettings.port": {"zh": "端口", "en": "Port"},
  "MobileSettings.portDescription": {"zh": "默认 {port}，修改后需重新配对。", "en": "Default {port}. Re-pair after changing it."},
  "MobileSettings.extraHosts": {"zh": "其他地址", "en": "Other addresses"},
  "MobileSettings.extraHostsDescription": {"zh": "IP 或域名，不带端口，以逗号分隔。", "en": "IP or host names without ports, comma-separated."},
  "MobileSettings.extraHostsInvalid": {"zh": "「{host}」不是 IP 或域名，去掉端口和 http://", "en": "“{host}” is not an IP or host name. Leave out the port and http://."},
  "MobileSettings.extraHostsTooMany": {"zh": "最多 {max} 个地址", "en": "At most {max} addresses"},
  "MobileSettings.ways": {"zh": "连接方式", "en": "How phones connect"},
  "MobileSettings.wifiTab": {"zh": "局域网", "en": "Local network"},
  "MobileSettings.bridgeTab": {"zh": "Curia 中转", "en": "Curia bridge"},
  "MobileSettings.wifi": {"zh": "局域网地址", "en": "Local network addresses"},
  "MobileSettings.wifiNone": {"zh": "没找到局域网地址", "en": "No local address found"},
  "MobileSettings.tailscale": {"zh": "Tailscale", "en": "Tailscale"},
  "MobileSettings.tailscaleDescription": {"zh": "手机和后端登录同一个 Tailscale 网络。", "en": "Connect the phone and backend to the same Tailscale network."},
  "MobileSettings.tailscaleReady": {"zh": "已就绪 · {name}", "en": "Ready · {name}"},
  "MobileSettings.tailscaleDownload": {"zh": "下载 Tailscale", "en": "Get Tailscale"},
  "MobileSettings.relay": {"zh": "自己的服务器（WireGuard）", "en": "Your own server (WireGuard)"},
  "MobileSettings.relayDescription": {"zh": "使用自有 Linux 中转服务器及手机 WireGuard。", "en": "Use your own Linux relay and WireGuard on the phone."},
  "MobileSettings.relaySetUp": {"zh": "设置", "en": "Set up"},
  "MobileSettings.relayShow": {"zh": "查看", "en": "Show"},
  "MobileSettings.relayHide": {"zh": "收起", "en": "Hide"},
  "MobileSettings.relayServer": {"zh": "服务器的公网 IP 或域名", "en": "Server's public IP or host name"},
  "MobileSettings.relayPort": {"zh": "UDP 端口", "en": "UDP port"},
  "MobileSettings.relayServerDescription": {"zh": "公网 Linux 服务器 · UDP 端口 · 带宽 Mbps（可选）", "en": "Public Linux server · UDP port · bandwidth Mbps (optional)"},
  "MobileSettings.relayBandwidth": {"zh": "带宽（Mbps）", "en": "Bandwidth (Mbps)"},
  "MobileSettings.relayBandwidthPlaceholder": {"zh": "带宽", "en": "Mbps"},
  "MobileSettings.relayCreate": {"zh": "生成配置", "en": "Create"},
  "MobileSettings.relayStep1": {"zh": "1. 在服务器 {server} 上执行脚本", "en": "1. Run the script on {server}"},
  "MobileSettings.relayStep1Description": {"zh": "在服务器以 root 执行脚本，放行 UDP {port}。", "en": "Run the script as root on the server and allow UDP {port}."},
  "MobileSettings.relayCopyScript": {"zh": "复制服务器脚本", "en": "Copy server script"},
  "MobileSettings.relayStep2": {"zh": "2. 电脑连上服务器", "en": "2. This computer reaches the server"},
  "MobileSettings.relayOff": {"zh": "打开「允许手机连接」后自动运行。", "en": "Runs once “Allow phones to connect” is on."},
  "MobileSettings.relayDownloading": {"zh": "正在下载 wireproxy…", "en": "Downloading wireproxy…"},
  "MobileSettings.relayConnected": {"zh": "已连上服务器，{ago}握手", "en": "Connected to the server, last handshake {ago}"},
  "MobileSettings.relayWaiting": {"zh": "正在连接，检查 UDP {port}。", "en": "Connecting. Check UDP {port}."},
  "MobileSettings.relayUnsupported": {"zh": "这个系统还不支持 WireGuard，可以改用 Curia 中转。", "en": "WireGuard is not available on this system yet. Curia bridge is available as an alternative."},
  "MobileSettings.relayDownloadFailed": {"zh": "下载 wireproxy 失败。确认能访问 GitHub 后点重试。", "en": "Could not download wireproxy. Check that GitHub is reachable, then retry."},
  "MobileSettings.relayExited": {"zh": "wireproxy 退出了，正在重新启动：{error}", "en": "wireproxy stopped and is restarting: {error}"},
  "MobileSettings.relayRetry": {"zh": "重试", "en": "Retry"},
  "MobileSettings.relayStep3": {"zh": "3. 手机扫码", "en": "3. Scan with the phone"},
  "MobileSettings.relayStep3Description": {"zh": "安装 WireGuard，扫描配置码并启用。", "en": "Install WireGuard, scan the config QR code, and enable it."},
  "MobileSettings.relayInstallCode": {"zh": "安装 WireGuard", "en": "Install WireGuard"},
  "MobileSettings.relayConfigCode": {"zh": "WireGuard 配置", "en": "WireGuard tunnel"},
  "MobileSettings.relayShowConfig": {"zh": "显示配置码", "en": "Show the code"},
  "MobileSettings.relayChangeServer": {"zh": "更换服务器", "en": "Change server"},
  "MobileSettings.relayRemove": {"zh": "停用", "en": "Turn off"},
  "MobileSettings.relayRemoveConfirm": {"zh": "停用 WireGuard？本机密钥将删除，手机配置失效。", "en": "Disable WireGuard? Local keys are removed and phone config expires."},
  "MobileSettings.bridge": {"zh": "自己的服务器（Curia 中转）", "en": "Your own server (Curia bridge)"},
  "MobileSettings.bridgeDescription": {"zh": "使用自有 Linux TCP 中转。", "en": "Use your own Linux TCP relay."},
  "MobileSettings.bridgeStep1": {"zh": "1. 在服务器上安装中转", "en": "1. Install the bridge on your server"},
  "MobileSettings.bridgeStep1Description": {"zh": "在服务器以 root 执行脚本，放行 TCP {port}。", "en": "Run the script as root on the server and allow TCP {port}."},
  "MobileSettings.bridgeCopyScript": {"zh": "复制安装脚本", "en": "Copy install script"},
  "MobileSettings.bridgeStep2": {"zh": "2. 填服务器地址", "en": "2. Enter the server's address"},
  "MobileSettings.bridgeStep2Description": {"zh": "公网 IP 或域名，默认端口 {port}。", "en": "Public IP or hostname, default port {port}."},
  "MobileSettings.bridgeInvalid": {"zh": "「{address}」不是 IP 或域名（可以带 :端口，不要带 ws://）", "en": "“{address}” is not an IP or host name (a :port may follow; leave out ws://)"},
  "MobileSettings.bridgeStep3": {"zh": "3. 手机连上", "en": "3. Phones connect"},
  "MobileSettings.bridgeStep3Description": {"zh": "重新连接或配对手机以同步中转。", "en": "Reconnect or pair the phone to sync the relay."},
  "MobileSettings.bridgeOff": {"zh": "打开「允许手机连接」后自动连接中转。", "en": "Connects to the bridge once “Allow phones to connect” is on."},
  "MobileSettings.bridgeConnecting": {"zh": "正在连接中转…", "en": "Connecting to relay…"},
  "MobileSettings.bridgeConnected": {"zh": "已连上中转 {address}", "en": "Connected to the bridge at {address}"},
  "MobileSettings.bridgeWrongSecret": {"zh": "中转身份不匹配。请核对并重新配置。", "en": "Relay identity mismatch. Verify and reconfigure."},
  "MobileSettings.bridgeFailed": {"zh": "连不上中转，正在重试：{error}", "en": "Cannot reach the bridge, retrying: {error}"},
  "MobileSettings.bridgeRemoveConfirm": {"zh": "停用中转？手机将无法通过它连接。", "en": "Disable relay? Phones will lose access through it."},
  "MobileSettings.guide": {"zh": "使用指南", "en": "User guide"},
  "MobileSettings.openGuide": {"zh": "打开", "en": "Open"},
  "MobileSettings.save": {"zh": "保存", "en": "Save"},
  "MobileSettings.devices": {"zh": "设备", "en": "Devices"},
  "MobileSettings.addPhone": {"zh": "添加手机", "en": "Add a phone"},
  "MobileSettings.newCode": {"zh": "换一个码", "en": "New code"},
  "MobileSettings.noDevices": {"zh": "还没有配对的手机。", "en": "No phones paired yet."},
  "MobileSettings.qrLabel": {"zh": "配对二维码", "en": "Pairing QR code"},
  "MobileSettings.scan": {"zh": "用手机扫描这个二维码", "en": "Scan this code with your phone"},
  "MobileSettings.scanHint": {"zh": "{minutes}:{seconds} 后失效，仅限一次使用。", "en": "Expires in {minutes}:{seconds}. Single use."},
  "MobileSettings.copyLink": {"zh": "复制配对链接", "en": "Copy pairing link"},
  "MobileSettings.cancel": {"zh": "取消", "en": "Cancel"},
  "MobileSettings.confirmTitle": {"zh": "「{name}」请求配对", "en": "“{name}” wants to pair"},
  "MobileSettings.codeLabel": {"zh": "确认码", "en": "Confirmation code"},
  "MobileSettings.confirmHint": {"zh": "确认两端的确认码一致。", "en": "Verify that the codes match."},
  "MobileSettings.operateWarning": {"zh": "操作权限允许发送消息、处理审批和调整权限。", "en": "Operate access permits messages, approvals and permission changes."},
  "MobileSettings.allowView": {"zh": "允许查看", "en": "View only"},
  "MobileSettings.allowOperate": {"zh": "允许查看和操作", "en": "View and operate"},
  "MobileSettings.refuse": {"zh": "拒绝", "en": "Refuse"},
  "MobileSettings.online": {"zh": "在线", "en": "Online"},
  "MobileSettings.lastSeen": {"zh": "{ago}在线", "en": "Last seen {ago}"},
  "MobileSettings.neverSeen": {"zh": "还没连过", "en": "Not connected yet"},
  "MobileSettings.pairedAgo": {"zh": "{ago}配对", "en": "Paired {ago}"},
  "MobileSettings.devicePush": {"zh": "App 推送已接通", "en": "App push on"},
  "MobileSettings.view": {"zh": "查看", "en": "View"},
  "MobileSettings.operate": {"zh": "操作", "en": "Operate"},
  "MobileSettings.revoke": {"zh": "撤销", "en": "Revoke"},
  "MobileSettings.revokeConfirm": {"zh": "撤销「{name}」的接入？现有运行保持不变。", "en": "Revoke access for {name}? Existing work continues."},
  "MobileSettings.web": {"zh": "网页", "en": "Web"},
  "MobileSettings.otherPlatform": {"zh": "其他", "en": "Other"},
  "MobileSettings.push": {"zh": "推送", "en": "Push"},
  "MobileSettings.pushUrl": {"zh": "ntfy 推送地址", "en": "ntfy topic URL"},
  "MobileSettings.app": {"zh": "手机端", "en": "Phone app"},
  "MobileSettings.download": {"zh": "手机客户端", "en": "Mobile clients"},
  "MobileSettings.android": {"zh": "Android 版", "en": "Android"},
  "MobileSettings.downloadDescription": {"zh": "在 GitHub Releases 下载 APK（多数手机选 arm64-v8a）；暂无 iOS 版。", "en": "Download the APK from GitHub Releases (most phones: arm64-v8a); no iOS app yet."},
  "MobileSettings.harmony": {"zh": "鸿蒙版", "en": "HarmonyOS"},
  "MobileSettings.harmonyDescription": {"zh": "下载未签名 HAP，开启开发者模式后用华为账号签名安装；步骤见使用指南。", "en": "Download the unsigned HAP, sign it with your Huawei account and install with developer mode on; see the guide."},
  "MobileSettings.openReleases": {"zh": "打开下载页", "en": "Open downloads"},
  "MobileSettings.clientSource": {"zh": "客户端源码", "en": "Client source"},
  "MobileSettings.harmonyBuildDescription": {"zh": "需构建并签名。", "en": "Build and sign the client."},
  "TitleNamingSettings.conversationTitleNaming": {"zh": "会话标题命名", "en": "Conversation title naming"},
  "TitleNamingSettings.description": {"zh": "关闭时沿用首条消息；开启后由会话所选模型在后台总结，手动重命名优先，每次计入用量。DeepSeek Harness 仅首轮生成。", "en": "Off keeps the first message. Otherwise the conversation's selected model summarizes in the background; manual names win and each summary counts toward usage. DeepSeek Harness titles only the first turn."},
  "TitleNamingSettings.off": {"zh": "关闭", "en": "Off"},
  "TitleNamingSettings.summarizeFirstTurn": {"zh": "首轮总结", "en": "Summarize first turn"},
  "TitleNamingSettings.updateEveryTurn": {"zh": "每轮更新", "en": "Update every turn"},
  "SettingsPage.groupRemote": {"zh": "远程接入", "en": "Remote access"},
  "InstalledAgentsSettings.scanningAgents": {"zh": "正在扫描本机可用的智能体…", "en": "Scanning this computer for available agents…"},
  "InstalledAgentsSettings.scanFailed": {"zh": "未能检测本机可用的智能体：{reason}", "en": "Could not check this computer for available agents: {reason}"},
  "InstalledAgentsSettings.noAgentsFound": {"zh": "没有检测到可用的外部智能体。", "en": "No available external agents were found."},
  "TaskChat.chatHistoryLoadFailed": {"zh": "未能读取聊天记录。", "en": "Could not load chat history."},
  "TaskChat.memberConversationLoadFailed": {"zh": "未能读取成员会话。", "en": "Could not load the member conversation."},
  "ConversationDraft.agentsRefreshFailed": {"zh": "未能刷新本机可用的智能体，当前显示上次的检测结果。", "en": "Could not refresh available agents on this computer. Showing the last check."},
  "ResumableSessions.environmentFailed": {"zh": "未能检测本机可用的智能体，暂时无法判断哪些历史会话可继续。", "en": "Could not check this computer for available agents, so sessions available to continue can’t be determined yet."},
  "ResumableSessions.environmentRefreshFailed": {"zh": "未能刷新本机可用的智能体，历史会话按上次的检测结果显示。", "en": "Could not refresh available agents on this computer. Sessions are shown using the last check."},
  "TodoPanel.loadFailed": {"zh": "未能读取待办。", "en": "Could not load the to-dos."},
  "ConversationChat.chatHistoryLoadFailed": {"zh": "未能读取聊天记录。", "en": "Could not load chat history."},
  "ConversationChat.chatHistoryRefreshFailed": {"zh": "未能刷新聊天记录，当前显示之前加载的内容。", "en": "Could not refresh chat history. Showing previously loaded content."},
  "MobileSettings.loadFailed": {"zh": "未能读取手机连接状态：{reason}", "en": "Could not read phone connection status: {reason}"},
  "ChatMentionMenu.loadFailed": {"zh": "未能加载，请重试。", "en": "Couldn’t load. Try again."},
  "Squads.draftConflict": {"zh": "团队已在其他窗口或设备上更新。保存已暂停，重新加载会丢弃你未保存的修改。", "en": "This team was updated elsewhere. Saving is paused; reloading discards your unsaved changes."},
  "SettingsPage.closeBehaviorSaveFailed": {"zh": "修改关闭窗口时的行为失败，请重试。", "en": "Could not change what happens when the window closes. Try again."},
  "ChatImages.imageUnavailable": {"zh": "图片不可用", "en": "Image unavailable"},
  "FileEditor.fileChangedOnDiskKeepingYourText": {"zh": "文件已在磁盘上更改，仍显示你之前的文本。", "en": "The file changed on disk. Showing your previous text."},
  "BrowserDownloads.syncing": {"zh": "正在同步", "en": "Syncing"},
} as const
