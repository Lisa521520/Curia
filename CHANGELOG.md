<!-- Modified for Curia; see MODIFICATIONS.md. -->
# 更新日志

版本号遵循[语义化版本](https://semver.org/lang/zh-CN/)。1.0 之前，破坏性改动升第二位，修复升第三位。桌面端和 core 之间的通信协议另有版本号 `PROTOCOL_VERSION`，单独计数。

## 未发布

### 新功能

- 输入框下方显示 DeepSeek Harness 会话统计：轮次、步数、输出速度、Token 总量、缓存命中与上下文占用；悬停或点击可查看模型/工具用时、首 token 延迟、Token 明细与上下文构成。

### 改进

- 文件树、文件标签、Git 面板与 Office 预览跟随界面字号放大，不再固定 12px；长文件名在文件树里省略，不再撑出横向滚动。
- 终端、浏览器、文件标签的悬停/选中底色、圆角与关闭按钮统一，终端标签补上悬停反馈；浏览器开始页搜索按钮与工作表标签补齐悬停，下载角标与来源会话标签对齐并支持查看全名。
- 检查器与任务视图切换补齐键盘焦点环；任务详情属性、Markdown 编辑框、任务列表空态、文件筛选框与已选会话右键的悬停/选中状态统一。
- 共享、收藏、任务筛选等语义选中色不再被通用悬停覆盖；主界面按钮悬停过渡由 320ms 调到 140ms，关闭态开关的轨道与滑块在浅色下更清楚。
- 删除任务确认会说明聊天记录及委派会话一并删除；归档清理 worktree、Git 推送空状态、审批规则共享时机、任务检查器空态等说明与实际行为一致。
- 浏览器「发送到会话」改为「添加到输入框」；微信远程命令与解除配对范围、SSH 后端手机连接与保持唤醒、代理警告、历史会话断开等文案已修正。
- 开机自启动说明不再只写 Windows；Agent 配置里技能/MCP 的「沿用外部配置」改为「沿用所选外部智能体的设置」。
- 服务商表单的说明更准确：Anthropic/Responses 地址分别写明哪些智能体可用，OpenAI Responses 地址补上说明；模型上限说明补示例并统一「思考档位」；「小任务」与 CC Switch「一次性导入」措辞更清楚。
- 服务商添加/编辑、CC Switch 导入等隐藏子页：返回链接与子页标题同排，子页标题、小节标题与字段标签的字号和字重层级统一；等宽字段里的中文占位提示改用界面字体。
- 服务商模型列表在 22px 字号下改为带标签的两列卡片，长模型 ID 和上下文数值不再被挤在过窄的列里；底部操作栏不再遮挡键盘聚焦的字段。
- 进入/退出服务商添加、编辑、导入子页，以及批量粘贴、删除模型、获取模型列表后，键盘焦点有明确落点并回到原按钮；Git 操作与项目信任弹窗取消后焦点回到触发处。
- 新建任务、账号、导入表单的字段标签字重统一；Git 提交说明、终端常用命令等等宽输入的提示文字改用界面字体。
- 智能体设置页的列表字号与字体更统一：名称、安装说明和按钮同一字号，版本号、状态与「详情」用次要字号，中文安装说明不再显示成等宽字体。
- 待办里重命名分组、编辑/新增条目或关闭新建表单后，键盘焦点回到对应按钮，不再掉到页面开头。
- 用面板右上角的关闭按钮收起文件、Git、终端、端口或浏览器面板后，键盘焦点回到对应工具栏按钮。
- 关闭活动的终端页签后焦点回到新的当前页签（最后一个则回新建终端按钮）；检查器关闭后回到检查器按钮，其标签支持方向键与 Home/End 切换。
- 在 Popover 里完成复制、保存等会关闭弹层的操作，从右键菜单打开对话框再取消，或在确认框里点取消后，键盘焦点回到触发按钮/原行，不再掉到页面开头。
- 浏览器下载浮层、聊天交付物和委派卡片的字号不再随界面字号放大而与聊天正文错位；Git 回退标签与中英文环境说明不再落入等宽字体。
- 22px 字号下，窄窗口里智能体安装命令的复制按钮不再单独换行，分段按钮和状态胶囊的文字不再被裁切或顶出背景。
- 重命名会话、任务、讨论或项目名后（Enter 保存或 Esc 取消），键盘焦点回到原来那一行/聊天标题/分组标题；任务看板/列表重命名后回到任务标题。
- 右键菜单里复制、置顶等不离开当前页的操作执行后，键盘焦点回到打开菜单的那一行/按钮，不再掉到页面开头。
- 关闭文件页签或浏览器标签后键盘焦点不再掉回页面开头：文件页签回到当前页签（最后一个则回文件树筛选框），浏览器标签回到当前标签（最后一个则回新建标签按钮）。
- 在端口面板用键盘停止一个服务后，焦点会留在面板里（优先下一个可停止的端口，否则面板控件），不再掉回页面开头。
- 浏览器面板的标签支持 ←/→/Home/End 切换，只有当前标签和它的关闭按钮进入 Tab 顺序；按菜单键或 Shift+F10 可打开标签的右键菜单。
- 输入框上方的引用预览按钮现在读作「查看 N 条引用与注释」，不再只念出「N 条注释」，读屏和悬停都能明白它是展开引用的。
- 浏览器面板开着多个标签时，当前标签保留更宽的标题（不再只剩一两个字母）；其余标签紧凑排列，放不下时横向滚动并自动露出当前标签。
- 文件面板打开多个文件时页签不再被挤成相同前缀（如两个「anal…」）：页签保持可读宽度、超出时横向滚动并自动露出当前页签，宽面板不变。
- 任务列表/看板：焦点在任务标题上按 ↑/↓/Home/End 可在任务间移动焦点（不打开任务），Enter 照常打开，和侧栏、提交历史一致。
- 右侧工具面板（文件/Git/终端/端口/浏览器）的分隔条双击可恢复默认宽度，窄窗口下按可用空间夹紧，与其他分隔条一致。
- 对话分栏/检查器的分隔条支持 Home/End 跳到最小/最大宽度，和文件树、Git、侧栏分隔条一致。
- 文件树很窄时筛选/`?` 搜索结果改为两行：文件名一行、路径末尾（含扩展名）一行，`analysis-flow.png` 与 `.svg`、不同目录下的同名文件不再都截成相同前缀；宽树仍单行。
- 文件树很窄时筛选框会收起放大镜并收紧边距（约 34px → 76px），`?` 搜索词不再只露出三四个字；宽面板保持原样。
- Git 提交搜索框按 ↓ 进入第一条提交（与分支搜索、文件筛选一致），随后可用 ↑/↓/Home/End 浏览提交历史。
- 文件树分隔条支持 Home/End 跳到最小/最大宽度、双击恢复默认宽度（受面板 40% 上限约束），与 Git 面板分隔条操作一致。
- 任务列表/看板的卡片：焦点在任务标题上按菜单键或 Shift+F10 可打开它的右键操作菜单（与侧栏、Git、文件树一致）。
- 侧栏会话列表支持 ↑/↓/Home/End 在可见会话间移动焦点（不改变当前打开的会话），Enter 照常打开焦点项，长列表不用逐项 Tab；焦点在会话/任务/讨论行上按菜单键或 Shift+F10 可打开它的右键菜单。
- Git 提交历史可用 ↑/↓/Home/End 在提交间移动焦点（右键菜单键与 Shift+F10 保留）；键盘浏览长历史不用再逐个 Tab。
- 文件树行上按 Esc 也能清空筛选并把焦点送回筛选框（筛选框里的 Esc 保持只清空），筛选框悬停提示同步说明。
- 已结束的命令终端上「常用命令」按钮禁用并说明原因，不再尝试写入，也不会误报“终端还没连上”。
- 终端页签与终端面板通过 `tab` / `tabpanel`、`aria-controls` / `aria-labelledby` 关联；已结束的只读终端不再抢键盘焦点，点页签时焦点留在页签上。
- 命令终端结束后变为只读：不再显示闪烁光标或接受输入，底部提示「命令已结束」和退出码；输出仍可选择、复制和引用。
- 终端页签只让当前页留在 Tab 顺序里（与文件页签一致）：方向键或 Home/End 切换后焦点跟着新页签，各页的关闭按钮仍可单独 Tab 到。
- 文件树键盘导航成环：筛选框按 ↓ 进入第一行，第一行按 ↑ 回到筛选框；筛选框的悬停提示也说明了这两个方向键。
- 文件树按名称筛选没有匹配时，提示旁可直接点「搜索整个项目」切换到 `?` 搜索，不用手动补问号；点后焦点留在筛选框，可直接改词或按 Esc 清空，提示也更短。
- Git 提交搜索不再每敲一个字就查询一次：停顿约 0.2 秒后只查最后输入的内容；清空、按 Esc 或切换分支仍立即生效。
- 输入框下方的会话统计保持一行：放大界面字号时读数不再把百分比挤到下一行，过长读数省略并悬停显示全文；字号、间距、高度和图标随界面字号缩放。
- 新建会话的智能体卡片在放大字号时名称不再折成两行：放不下时自动改为整行单列，过长名称省略并悬停显示全名。
- Git 面板较窄时，放大界面字号后「新建」到「提交」仍保持一行，不再把「提交」单独挤到下一行。
- 任务页的标题和工具在放大界面字号后仍保持一行：搜索框先让出宽度，不再把筛选和「新建任务」挤到标题下面。
- 文件树的筛选框在窄栏里不再截断提示文字。
- 文件面板：项目选择不再混入一串无项目会话的 workspace；无项目会话也能浏览自己的 workspace，聊天里的交付物和外部文件在自己的文件夹中打开、可编辑。
- 文件面板：文件树可手动刷新、加载中和空文件夹有提示，读取失败的目录重新展开会重试；搜索到的文件夹会展开并滚到它；文件页签支持方向键、Home/End 和中键关闭。
- Git 面板：禁用的工具按钮会说明原因；新建分支等对话框可回车提交，提交信息框支持 Ctrl/⌘+Enter；强制推送在切换远端或目标分支后自动取消。
- 终端：回滚保留 8000 行；中文或 emoji 后面的链接点得准；页签支持方向键切页，关掉后台页签或点当前页签后焦点回到终端。
- 端口：显示可访问地址并可复制；已有 localhost/127.0.0.1/[::1] 页签会复用；范围计数与空状态跟着所选范围走，断连或旧 core 不再一直转圈。
- 工具面板：上下叠放时每组工具记住自己的分隔位置，新的一组默认对半分，不再沿用上一组挤成一条的宽度。
- 用户消息里的本机路径（如 `C:\Users\…\采购`）也能点击，文件和文件夹直接在文件面板打开；引号里带空格的路径按整条识别。
- 会话里提到过的文件夹会被记住：后续回复只写文件名，点击也能在对应的外部文件夹里打开。
- 聊天里的文件、文件夹和项目引用点击后都在文件面板打开，不再跳到系统资源管理器。
- 网页里右键可打开链接、复制链接或选中的文字、剪切粘贴，以及后退、前进、刷新、打印和开发者工具。
- 浏览器工具栏的后退、前进按钮会随页面历史置灰；地址栏按 Esc 还原当前网址并离开。
- 关闭浏览器标签页后按 Ctrl/⌘+Shift+T 可重新打开；标签右键菜单可复制标签页、关闭右侧标签页。
- 浏览器标签页可左右拖动排序；滚轮可横向滚动标签栏，双击标签栏空白处新建标签页。
- 右键标签页可重新加载、复制链接地址、关闭其他标签页或关闭它。
- 浏览器面板打开时可用 Ctrl/⌘+T 新建、Ctrl/⌘+W 关闭、Ctrl+Tab 切换、Ctrl/⌘+R 或 F5 刷新标签页。
- 点击网页里新开的链接会切到新标签页并把键盘交给它；按住 Ctrl/⌘ 或用中键点仍在后台打开。
- 浏览器的新标签页改为开始页：可搜索或输入网址、切换 Bing / 百度 / Google，并列出收藏与常去页面。
- 地址栏输入的不是网址时直接搜索，下拉第一条给出搜索建议；收藏的页面也出现在新标签页。
- 对话栏较窄时，输入框底部的智能体与模型选项保持一行：名称用省略号收窄（悬停可看全名），权限选择和发送按钮不被挤掉；再窄时自动换行，名称不再缩成只剩箭头。
- 较窄对话中的表格不再把英文词和链接从中间拆断；列宽放不下时整张表格可横向滚动。
- 浏览器面板较窄时标签页更易读：当前标签加宽，其它标签悬停或聚焦才显示关闭按钮，宽度不足时省去图标给标题。
- 输入框里的智能体选择器统一叫「智能体」，悬停提示与读屏不再混用英文「Agent」。
- 输入框下方的会话统计悬停卡片左对齐对应读数，靠近窗口右侧时自动收进窗口内，不再超出或被裁掉。
- 输入框下方的会话统计字号放大一级（随界面字号缩放），悬停卡片里的用时与用量明细同步放大；字体类型不变。
- 浏览器标签在较宽的浏览器面板里不再被拉成超长空白块。
- 长会话运行中刷新会话统计只解析新追加的记录，不再每次重读整份日志造成卡顿。
- 单帧解压超过 128MB 或解压总量达 330MB 的超大会话日志也能显示统计；首次读取内存约降到四分之一，刷新时其它操作不再卡顿。

### 修复

- 设置里的按钮悬停到同一底色并加深：新增、导入、保存、取消等不再出现有的悬停变白、有的变暗。
- 文件、浏览器和终端面板调窄后，当前标签都会重新滚入视野，不再只看得到旁边几个未选中的标签；调整面板宽度时自动跟随。
- 终端「常用命令」菜单底部的「＋ 添加常用命令」在窄面板或大字号下不再把「令」折到第二行；说明文字改为单行省略。
- 文件树里只输入 `?` 或把搜索词删空时，不再扫描整个项目并列出无关文件；改为提示输入文件名或路径，等有搜索词再查。
- 端口停止确认的文案改为「停止 服务（端口 18999）？」/“Stop Service (port 18999)?”，不再出现冒号前的空格。
- Git 宽屏三栏的分隔条上限跟随实际布局（分支 28%、详情 36%，中栏至少 260px）：拖到视觉上限后不再出现数值继续涨、手柄不动；双击恢复默认值也被钳在上限内。
- 侧栏置顶/项目分组的折叠箭头在键盘聚焦分组标题时也会显示，不再只有鼠标悬停才看得到展开状态。
- Git 分支搜索按 Esc 清空时不再让按键继续冒泡（与提交搜索一致），不会顺带触发别的 Esc 行为；搜索为空时 Esc 仍交给上层。
- 文件树的宽度上限跟随面板（40%）计算：方向键/拖动到上限后不再「手柄不动但记忆宽度和读屏数值继续涨」，面板变窄后再拖也能立即响应。
- 文件树 `?` 搜索不再把旧关键词的结果留在新关键词下，也不再在搜索失败时显示成「没有匹配的文件」：搜索中显示「正在搜索…」，失败提示可刷新重试。
- 关闭仍在运行的命令终端页签前会先确认，不再一点「×」就结束开发服务或长命令；已结束的命令和普通终端照旧直接关闭。
- 端口面板一次扫描失败时不再把刚发现的端口清空：旧列表保留并显示原因，可点「重试」立即再扫，下一次成功扫描自动恢复。
- Git 提交历史刷新时不再整段闪空：新一页到达前保留原列表和滚动位置；切换分支或搜索时才清空。
- 文件树的空文件夹提示在窄栏里不再把最后一个字单独挤到下一行，文案缩短并自动平衡换行。
- 空仓库的 Git 分支和提交列表、无收藏的分支列表，不再显示成「没有匹配的…」。
- 端口面板在断连或旧 core 时不再无限显示「正在发现…」；停止确认里的「终端标签保留」只在确有终端标签时出现。
- 右键点击文件链接不再提示找不到文件，菜单与左键一样能打开文件；文件夹链接的「打开文件夹」真正打开文件夹。
- 聊天回复里的文件链接改用与正文一致的字体；回复指向的文件夹在文件面板中打开，不再显示为无法作为文本打开的目录。
- 回复从项目外文件夹读到的文件，点击文件名也能在该文件夹中打开预览，不再提示找不到文件。
- 关闭当前标签页后切到右边的标签页，没有则切左边；中键可关闭标签页。
- 自动调度的任务在 core 于首条指令提交前退出后，重启会恢复原任务并仅补发一次；已提交的指令不重复执行。
- 后端启动或替换并发进行时不再重复拉起 core；启动器崩溃留下的启动租约可超时接管。
- core 或浏览器清理卡住时，应用退出和后端更新不再无限等待；超时只退出当前进程，保留 daemon 与 Agent 会话以便恢复。
- 切换 DeepSeek Harness 启动器后，旧主目录中的外部会话导入与统计仍然可读，同一 sessionId 不重复计算。
- 关闭终端在终止失败时保留标签与进程记录，不再留下无法找回的 shell 和监听端口；确认退出后才移除。
- 切换设置分类不再清空未保存的账号密钥、手机地址等草稿；菜单 Tab 焦点返回触发器，悬停提示可被读屏朗读。
- 工作树批量或自动清理在最终删除前重新检查，不再删掉随后产生的独占提交或不可重建的忽略文件。
- WSL 或 SSH 后端同版本重新构建后也会正确替换；旧 core 未退出时不再误连，连接或握手超时后会自动重试。
- 队列消息在发送或切换阶段的崩溃边界后不再丢失；恢复会续传未迁移的消息且不重复。
- 在 WSL 里用 DeepSeek Harness 发首条消息不再报 internal error，会话统计、个人模型配置与外部会话导入也使用 dsh 启动器实际的配置目录。
- Pi 加载 Curia MCP 失败时，提示会说明需要停用 pi-mcp-adapter 等替换内置 MCP 的扩展。
- Claude Code 未登录时提示在当前运行位置的终端运行 claude 并执行 /login；其它智能体或正常的 /login 说明不再被替换。
- 拖动浏览器等工具与对话之间的分隔条，不再把对话栏挤到看不见输入框；到最小宽度后继续拖会收起工具或让工具占满窗口。
- 会话统计的悬浮卡片在鼠标移到读数之间的空白、卡片下方或其它区域后会及时收起，不再一直停留在屏幕上。
- 打开检查器不再把对话栏和输入框挤到不可用：空间不足时先自动收起会话列表，仍不够时检查器浮在对话右侧；拖动检查器分隔条也最多占到对话仍保留 500px 宽的位置。
- 窄窗口开着浏览器时，会话列表自动收成图标栏，关掉浏览器或拉宽窗口后恢复；输入框不再被挤到只剩一个图标。
- 打开设置再关闭后，右侧工具面板不再从零宽度重新展开、让对话栏闪一下。
- 会话统计在一轮开始或结束时不再闪烁消失；字数被截断时先显示完整提示；点击统计卡片内部不再把它关掉；上下文百分比不再被截断。
- 会话统计的字体明确跟随界面字体，不再被对话的阅读字体带走。
- 额度卡里点了使用重置卡后，即使请求在鼠标移开后才完成，卡片也会按悬停规则收起。
- 悬停提示的按钮或其所在区域被移除后，提示不再留在屏幕上。
- 会话统计的 Token 总量与缓存命中现在计入失败重试的模型调用，与 DeepSeek Harness 自身的用量一致。
- 会话日志过大或无法解码时，统计不再显示残缺数字或旧值。
- 并发刷新 DeepSeek Harness 会话统计不再把同一段压缩日志重复计入轮次、Token 和耗时。
- 任务与讨论的检查器/成员面板在窄窗口下同样先收起会话列表，关掉浏览器或空间足够后自动恢复；分隔条双击可回到默认宽度。
- 分栏检查器标题里的凭据与列表一样打码；已归档或委派的会话不再被拆进分栏，已删除会话的分栏快捷键也不再进入空白页。
- 点击后栏的检查器按钮会切到那一栏并打开检查器，不再把已打开的检查器关掉；分栏分隔条的方向键与读屏范围按实际可拖范围。
- 焦点在设置页搜索框等输入框时，按 Esc 也能关闭设置页。
- 从浏览器发送到聊天时，任务详情页会自动切回任务聊天；群聊草稿会把文字追加到群聊主题，不再写进隐藏的单聊草稿（截图仍提示暂不支持）。
- 新建任务正在创建时，按 Esc 或点关闭不再让弹窗先消失、随后又被带到新任务页或启动弹窗。
- 文件树刷新时，较慢的旧目录请求不再覆盖新结果。
- 设置搜索没有匹配项时，右侧内容改为空状态，不再继续显示上一个设置页。
- 检查器切到其它标签再切回「变更」时先显示变更列表，不再停留在之前打开的文件 diff。
- 分栏中打开检查器时尽量保留两栏：空间够就先收起会话列表，并按两栏各自的最小宽度限制检查器宽度；实在放不下才浮在栏上。
- 从浏览器发送到聊天时，尚未开始聊天的源调查任务会把内容送到它的来源会话，而不是另开一个单聊草稿。
- 单聊与群聊草稿来回切换且没有改文字时，句中的文件提及和其它 @ 提及保持原位，不再被清空或挪到句尾。
- 设置搜索临时没有匹配项时，其它设置页里未保存的编辑仍保留，清空搜索后还在。
- 从搜索打开已归档或委派会话时不再顶替当前分栏；原本的两栏会在重新选中其中一栏时恢复。
- 智能体仍在处理当前回合时不再允许把任务手动「标记完成」，需等这一轮结束或先停止它，避免已完成任务背后还有 Agent 继续写入。
- 会话列表已收起时，从「智能体」或「任务」切回「会话」不再重播一次收起动画、闪过被裁掉的会话文字，直接显示图标栏。
- 输入框下方的智能体切换菜单改用各智能体自己的图标，不再因为当前会话用的是 Qwen 等模型，就把「DeepSeek Harness」显示成别的模型标志。
- 悬停提示统一成与「会话统计」一致的白色卡片：发送选项、图标按钮提示等不再使用黑色底，键帽和文字保持清晰。
- 输入框下方已经写明当前值的按钮（权限模式、模型、智能体、项目）不再在悬停时弹出「发下一条消息时按这个启动」或项目路径等文字；只有图标按钮保留提示。
- 悬停卡片字号统一为与「会话统计」一致的 14px（随界面字号设置缩放）：图标提示、发送选项、会话预览、用量说明等不再有的 12px、有的 14px。

## 0.22.3-lite.223 — 2026-12-22

### 修复

- 会话右键菜单在高缩放或大字号下不再溢出到够不到「归档/删除」。
- 导出子菜单鼠标斜向移入不再被相邻菜单行立即关闭。
- Office 预览排队时重开同一文档不再误报转换失败或重复转换。
- 折叠会话栏时文字随抽屉边缘滑出，不再突然消失或残留叠在图标上；图标栏各行统一为 32px 等距，折叠/展开时折叠按钮与图标都停在原位，不再上移，按钮底色也不再闪动。
- 点击折叠会话栏按钮时，按钮不再左右轻微抖动。
- 折叠会话栏时文件夹名称和项目位置也随抽屉边缘滑出，不再突然消失；搜索和新建按钮同样随边缘收起。
- 展开与图标栏里的会话图标现在完全一致，折叠/展开时不再有约 1px 的高度变化或轻微上下跳动。
- 顶部 Curia 图标上移 1px，与字标垂直居中对齐。
- 设置里可以改「关闭窗口时」的行为（最小化到托盘 / 每次询问 / 直接退出），选过「记住」也能再改回来。
- 聊天里的命令、文件行标签（如「命令」）不再被压成半个字，过长时只省略命令本身。
- 界面动效选「开启」时，转圈与等待提示等循环动效不再被系统的「动画效果」关闭。
- 选中对话里的文字或打开菜单时，右侧浏览器里的网页不再突然放大、变模糊。
- 会话悬停预览里的「智能体」一栏，DeepSeek Harness 会话显示模型名（如 deepseek-flash）而不是原始模型标识。
- 侧栏运行中的会话重新显示「运行中」第二行，折叠成图标栏时这些行保持原高度，下方图标不再上移。
- 畸形的本地 WebSocket 请求不再导致 core 崩溃。
- 清理工作树（含到期自动清理）不再删除仍有终端命令在运行的目录，开发服务器与其文件不再被误删。
- 并发开启手机接入不再 fork 出多余的网关孤儿进程，停止时所有已 fork 的网关一并退出。
- 多项目启动中途失败时，本次新建的工作树目录不再残留。
- 退出 Curia 时，智能体及其启动的子进程不再残留在后台运行。
- 智能体退出后，会话不再因其后台子进程未结束而一直卡在「运行中」，升级与退出不再被阻塞。
- 无 Git 的源码目录打包 Windows 安装包不再直接失败，归档哈希与版本校验保留。
- Windows 原生以 node 直接运行打包脚本不再因 pnpm shim 解析失败。

### 改进

- 进行中的讨论（群聊）在会话列表和标题栏显示转圈，和运行中的会话一致。
- 会话列表的每个分组直接列出全部会话，不再用「显示更多 / 收起」截断；折叠整组仍点文件夹图标。
- 聊天里变更文件的「显示更多文件 / 收起」改为与其它折叠一致地平滑展开，不再瞬间跳高。
- 输入框上方的排队消息列表、交付文件列表的「显示更多 / 收起」同样改为平滑展开，不再瞬间跳高。
- 会话右键菜单完整展开不滚动并精简重复项，新增「复制 Session ID」，三种导出收进「导出会话」子菜单，右侧不再显示英文快捷键。
- 发布隐私检查对二进制与超大文件给出告警而非静默跳过，并识别更多个人目录路径。
- Windows 安装器在安装末尾重写升级链读取的注册表并落 install-ok 标记，附安装后校验脚本以检出半安装。

## 0.22.3-lite.222 — 2026-12-18

### 修复

- 微信远程恢复对话时，后台微信连接短暂重连不再中断正在进行的恢复。
- 微信远程恢复遇到可重试的启动失败会自动再试一次；仍然失败时显示具体原因，而不是只提示去 Curia 桌面查看。

## 0.22.3-lite.220 — 2026-12-18

### 修复

- 微信远程不再卡在「对话已停止 → 发送 /resume」又被拒绝：普通对话在微信发消息会自动恢复，完全访问对话发送 `/resume` 确认后恢复；绑定页会提前说明。
- 微信远程在智能体运行时收到的消息会排队，本轮结束后继续发送，不再直接丢失。
- 微信远程保存回复上下文，重启或短暂网络波动后无需先发消息即可继续收到回复；微信 24 小时回复窗口用尽时会提示先发一条消息恢复，不再误判为上下文失效。
- 微信远程对图片、语音、文件等非文字消息给出提示，不再静默忽略；离线期间收到的消息不再因超过 10 分钟被丢弃。
- 手机端和鸿蒙端连接时，遇到一个不属于已配对电脑的地址会继续尝试其他地址、中转或 Tailscale，而不是立刻失败；电脑的新地址会替换旧地址。
- 在电脑关闭手机连接后，手机不再每 30 秒无限重连，而是显示已断开，并在回到前台或手动重连时再试。
- 手机中转只在手机网关就绪后启动；网关失败时不再显示已连接，也不会把失效的隧道地址放进配对信息。手机连接失败时会显示原因和尝试过的地址。
- Android 连接期间每 60 秒检查一次后台连接，网络切换后不再一直显示在线却发不出消息；鸿蒙端规划阶段的任务会话现在也能自动恢复并从手机发送。
- 冷启动 WSL 后端时第一轮探测会等待更久，不再把仍在启动的发行版误判为未安装；Windows 上 SSH 后端的启动轮询会逐步退避。
- 关闭或更改 Curia 中转后，已连接的手机连接会一起断开；中转服务的等待连接也计入并发上限；Ubuntu/Debian 上安装中转不再卡在系统自带的过旧 Node。
- 后端位置设置只在确实选择 WSL 或 SSH 远程后端时显示对应的局域网手机限制。

### 改进

- 个人微信远程文档补充自动恢复、排队、完全访问确认、仅文字消息和 24 小时回复窗口的说明；设置页会提示已停止对话的恢复方式。

## 0.22.3-lite.219 — 2026-12-18

### 修复

- 聊天输入框、选择器、菜单、列表行和状态栏用量按钮恢复清晰的键盘焦点，输入框聚焦时边框高亮。
- 窄面板中的进行中状态行、子智能体扇面、长工具名、预览卡操作、浏览器标签、问题标签、停靠栏按钮和文件标签不再被裁切或互相遮挡；文件标签保留关闭按钮。
- 任务对话的头栏不再把元数据和操作按钮压在聊天内容下；任务看板列宽不再低于 240 像素。
- 状态栏的更新、用量、工作树和保持唤醒按钮保持为一组，不再被工作树按钮拆开。
- 工作树、改动或分支读取失败时显示错误和重试，不再一直显示加载或空状态。
- 聊天里的警告文字、状态标签和协作提示在浅色配色下更易读；英文界面的 Markdown 提示标题不再显示中文。
- 手动折叠的会话列表在返回会话页时保持折叠；置顶智能体的菜单可以再点一次关闭；图标栏的焦点环完整显示。
- 设置搜索能找到浅色/深色、配色方案和通知触发方式；服务商地址错误显示在对应输入框下；代理在单一地址与按协议配置间切换不再丢失已填地址；运行位置不可用时不再显示空白页。
- 聊天输入框恢复服务商选择，移交时也能选择目标服务商；计划审批卡出现后可直接用数字键、回车和 Esc 操作。
- 新建任务标题与详情只显示一层焦点边框；智能体编辑中的校验错误会随输入清除；删除账号确认改为先取消、危险色确认。
- 手机端输入时提示不再被键盘遮挡，长审批面板不会把答案和输入框挤出屏幕，图片读取失败可点击重试；鸿蒙端的错误提示不再被输入区遮挡，发送按钮不再被项目名挤出屏幕，配对页可以滚动到底部。
- 手机端和鸿蒙端归档全部会话后显示空状态，而不是只剩一个空白列表。

### 改进

- 创建 PR、Git 问题和删除账号确认等对话框补齐可访问名称；任务、文件、终端、浏览器和 Git 的标签与列表统一使用 2px 键盘焦点环。
- 运行位置、手机中继端口和带宽等设置项补充可见标签；代理检测在加载或失败时显示对应状态。
- 手机端选择器、计划选项和开关补充选中状态与读屏标签；鸿蒙端问题选项补充勾选反馈。

## 0.22.3-lite.218 — 2026-12-18

### 修复

- 权限模式名称统一为「计划模式 / 请求批准 / 自动批准 / 完全访问」；Claude Code、Codex、DeepSeek Harness 等的权限菜单现在一致。
- 新建会话、移交、任务、讨论、计划执行、手机端和鸿蒙端同步使用这套名称；原生专属模式保留原名。
- 计划执行卡按当前智能体显示权限名；DeepSeek Harness 的计划只提供它能执行的模式；任务启动对话框显示当前模式的真实说明。

## 0.22.3-lite.217 — 2026-12-18

### 修复

- Claude Code、Codex、DeepSeek Harness 等共用同一套权限模式名称：计划模式、逐项确认、自动接受编辑、全部放行；Gemini CLI、Kimi Code、TRAE 等不再显示英文或旧名。
- 新建会话、移交、任务、讨论和计划执行里的权限选择器使用同一套名称；原生专有模式保留原名。
- 计划执行卡按当前智能体显示权限名；DeepSeek Harness 的计划只提供它能执行的模式。
- 任务启动对话框显示当前权限模式的真实说明，不再总是「先制定计划」；讨论的全部放行提示统一为「全部放行」。

## 0.22.3-lite.216 — 2026-12-18

### 修复

- 新建会话页不再允许发送尚未扫描到、或角色所指定但不可用的智能体。
- 设置里搜索「开机自启动」「普通会话提醒事件」等常规项时，会打开对应的标签并定位到匹配项。
- 历史查询按指定日期范围检索聊天内容，群聊主题和已完成的发言也能被关键词找到；不存在的日期会被拒绝。
- 工作台连接失败、历史会话扫描失败或切换运行位置时，不再反复重连、丢掉已缓存的智能体和历史，或先显示上一个运行位置的数据；较慢启动的后台不会被当成不存在而重复启动。
- 文件、终端、浏览器和 Git 面板页面卡死或崩溃后仍可关闭、重新打开；请求弹层会自动恢复，且不会无限重建。
- 启动或安装更新时，过期的后台记录不再导致 Curia 结束无关进程；复用已有工作目录前会确认它确实属于当前仓库。
- 移动端离线查看聊天图片后，重连会重新加载，不再一直转圈。
- 聊天平台和受限会话不再误拒 Store 安装的 Codex（包括版本号带 `-alpha` 的较新预发布版）；DeepSeek Harness 桌面版低于 `0.2.2-rc.5` 的预发布版不再被当成可用，旧桌面版会提示安装独立 CLI。
- DeepSeek Harness 会话所在路径包含版本样式目录时，不再载入旧一代历史。
- macOS / Linux 停止托管端口前会复核进程身份；Windows 下 Codex、DeepSeek Harness 的启动路径与 `.cmd` 垫片校验更严格，避免启动到其他目录的程序。

## 0.22.3-lite.215 — 2026-12-18

### 修复

- Windows 上只安装 Codex 桌面版时，外部智能体列表不再漏掉 Codex，它的历史会话也会出现。

### 改进

- Windows 上的 DeepSeek Harness 桌面版 `0.2.2-rc.5` 及以后可直接识别和使用，无需另装独立 CLI。

## 0.22.3-lite.214 — 2026-12-17

- 用户截图整窗模糊：「这咋了，又是bug」「能不能不要那么多bug了」。
- 查明：18:47:41 `renderer.log` = `render-process-gone reason=crashed exitCode=15`；主进程与 core 都活着，只有 renderer 子进程死了，窗口只剩透明/亚克力底 → 看起来整窗模糊。触发来自用户旧会话 a084c63f 的「试一试」：DSH CUA 测试读了 `_work/harness_config/expr_213_*.js` 后执行了我们自己的调试脚本 `python _work\curia_picker_fix\start_debug213.py debug`（18:47:21，stage 最后一笔 tool_call），把界面进程打断；不是数据损坏，也不是 213 的扫描逻辑。已 `conversations.stop` 结束该测试并恢复窗口（core 仍 41020；后来 2cc27a0d 团队会话正常在跑）。
- 修（main/index.ts `render-process-gone`）：非正常退出时自动 `win.webContents.reload()`（首次 250ms 后，之后再试间隔 1s；60s/2min 内 >3 次则弹原生对话框「重新加载界面 / 退出 Curia」，不再无声留白）；每次写 `renderer.log`（`renderer crashed; reloading window (attempt N)`、`asking before reloading`）。后台与运行中的 agent 不受影响；autostart 隐藏窗口也会自动恢复。
- 版本 0.22.3-lite.214；测试见 README 214 段。

## 0.22.3-lite.213 — 2026-12-17

- 用户截图新建会话页：「这个页面我不喜欢，应该是首先扫描用户有哪些才显示啊，全部显示搞啥呢」——截图里 14 个智能体全列出来、历史会话显示「暂无可继续的历史会话。」，是连接/扫描前的兜底状态（`detectedAgents(null)` 返回全部 `AGENT_KINDS`；历史缓存缺失/刷新时显示空）。
- 修：
  - `installed-agents.ts` 新增 `scannedAgents(env, disabled)` / `useScannedAgents()`：扫描前 []，扫描后只返回 `status !== 'missing'` 且未禁用的；一个都没找到也返回 []（不再回退全部）。
  - `ConversationDraft`：核心支持 `environment` 扫描时，未扫描到 → 显示「正在扫描本机可用的智能体…」，不渲染智能体卡片；扫描完成只列实际找到的（本机 Codex + DeepSeek Harness）；若一个都没检测到 → 显示「没有检测到可用的外部智能体。」+「去设置检测」（打开 设置→智能体）。若扫描前选中/带入的 agent 不在扫描结果内，自动切到第一个可用 agent。不支持 environment 的旧核心保留原全部列表回退（测试环境仍走该路径）。
  - `DraftHistorySessions`：`loading`/`environment` 未就绪时不显示「暂无可继续的历史会话。」，改显示「正在查找本机的外部会话…」；缓存/扫描有结果才显示列表或真实空态。
  - 新增 `ConversationDraft.scanningAgents` / `noAgentsFound` / `checkAgentsInSettings` 文案与扫描态样式；`installed-agents.test.ts` 加 `scannedAgents` 3 组用例。
- 版本 0.22.3-lite.213；验证见 README 213 段。

## 0.22.3-lite.212 — 2026-12-17

- 用户截图（展开后的历史会话）：「不符合我这个软件的风格！自己琢磨」；「此外，加一个搜索历史会话」。
- 重做草稿页历史会话，全部改用 Curia 自己的控件语言：
  - 行不再是带边框的「接着聊」按钮 + 设置页式列表，而是整行可点的 `.menu-item` 行（与侧栏/菜单一致）：20px 代理图标、标题 + 项目名次行、右侧时间；无边框、无按钮、无内嵌滚动条；hover 用 `--surface-muted`。
  - 收起时 3 行平铺在页面上；右上角标题行是原生 `.chat-picker` 小触发器「全部 53 ▾」；点开是 **Popover + `.menu` 下拉**（应用自己的菜单表面：白底、细边、圆角、阴影、菜单滚动条），不再把长列表塞进页面/挤到项目选择器。
  - 下拉顶部有 **搜索历史会话** 输入框（`input.menu-search`，打开自动聚焦、sticky 顶部；匹配 title/firstPrompt/项目/agent；回车接着聊第一条；无结果 `ResumableSessions.noMatches`）；下拉打开时收起 3 行，Escape/点击外部关闭并清空搜索。
  - `ResumableSessionList` 保留给设置→历史会话与引导（原样式）；新增 `DraftHistoryRow` 专用于草稿页。
- 版本 0.22.3-lite.212；验证见 README 212 段。

## 0.22.3-lite.211 — 2026-12-17

- 用户：「设置有一个常规，把这些小按钮都并到常规里」。
- 设置侧栏「应用」组由 外观 / 会话通知 / 开机自启动 三个小项合并为一个 **常规 (General)**；常规页顶部三个小标签（外观 / 会话通知 / 开机自启动，`Segmented`）切换原有三个设置组件，内容不变。
- 兼容旧入口：`settingsSection` 为 `appearance` / `session-bell` / `autostart` 时仍打开常规并定位对应标签；默认打开常规（外观标签）。搜索词合并到 `general`（外观/字体/通知/开机自启等关键词都能搜到常规）。`SettingsPage.test.ts` 更新为 10 个分类并加旧链接兼容用例。

## 0.22.3-lite.210 — 2026-12-17

- 用户：「去除冗余文字」「不要跳转到设置！自己就可以下拉全部行不行」。
- 历史过滤：DSH 里 Curia 自己起的辅助会话（子代理/智能体配置/圆桌成员等，标题其实是内部提示词）混进了「历史会话」（截图第三条「用户用 @ 点名智能体时…」）。`resumable-sessions.ts` 新增 `isInternalHistorySession`，排除前缀：`用户用 @ 点名智能体时` / `此会话还包含以下项目` / `你是用户配置的智能体「` / `你正在参加` / `回复里列出要用户之后去做的事时`。113 个外部会话里 108 个可继续者 → 过滤 55 个内部会话，剩 **53** 个真实会话；草稿页和设置历史共用同一过滤（设置显示「找到 53 个会话」）。
- 草稿页「历史会话」：去掉会跳转设置的「查看全部会话」，改为**就地展开/收起**（`展开全部` ↔ `收起`，`aria-expanded`；全部 53 行在草稿页内滚动显示，`max-height: min(48vh,430px)`）；超过 3 条才显示按钮；行 title 提示从长 firstPrompt 改为 title（少一段冗余文字）。
- 单测：新增 `resumable-sessions.test.ts`（内部前缀过滤 + 只列用户会话）。

## 0.22.3-lite.209 — 2026-12-17

- 208 实测：boot-cache 带 environment 后，`rows=13` 首帧就有；但历史区仍要等 `connection === 'connected'`（2.6s）才显示——`DraftHistorySessions`/`HistorySessionsSettings` 的 `!connected` 分支先于缓存列表渲染，缓存被「连接工作台后继续检查」挡住。
- 修：有缓存 sessions 就直接渲染历史列表（草稿页 3 行 / 设置全部 108 行）；只有无缓存时才显示 disconnected/finding。连接后仍后台刷新。

## 0.22.3-lite.208 — 2026-12-17

- 207 实测（带缓存重启）：`rows=13` 在首帧（pn≈377ms）就出现（boot-cache 生效）；但历史区缓存行数仍是 0，因为 `canResume` 依赖的 `environment`/`modelProviders` 还没有（它们是连接后才异步取的），缓存的历史被 readiness 过滤掉。
- 修：`boot-cache` 同时缓存 `environment`（~7.5KB）与 `modelProviders`；`useCore` 初始 state 水合；订阅时一并写回。缓存历史首帧即可通过 readiness，直接显示 3 行。`RETRY_MS` 1000→250ms，冷启动时更快连上新 core。
- 207 启动打点实测的 3.1s：`start 206ms → endpoint(旧 core.json) 211 → endpoint(新) 3308 → rpc 3312 → tasks 3314 → conversations 3326 → rendered 3338`。这是安装/调试强制杀旧 core 后立刻启动 GUI 的竞态（旧 core.json 仍在、连接旧 core 挂到旧进程退出）；正常手动启动 core 是 detached 常驻的，不会遇到；真正开机自启由后台预热消除冷启动。`hist:load-start 3353 → load-end 10113`（6.76s 扫描，缓存后不再挡 UI）。
- 版本 0.22.3-lite.208；验证见 README 208 段。

## 0.22.3-lite.207 — 2026-12-17

- 用户：把该准备的都提前缓冲好，别让打开软件界面等半天；设置里加「开机自启动」。
- 开机自启动：设置 → 应用 → 开机自启动（`AutostartSettings`，Toggle）：主进程 `app.setLoginItemSettings({openAtLogin, path: process.execPath, args: ['--autostart']})` 写系统登录启动项；`getAutostart` 读实际状态；带 `--autostart` 登录启动时窗口在托盘中预热不弹窗（`ready-to-show` 不 show；托盘/再点图标 second-instance → revealMainWindow 秒开），托盘不可用时照常显示。IPC `antumi:autostart-get/set`，preload/desktop-bridge 透传，shared/autostart 校验；无桌面桥时开关不可用。
- 预缓冲：① `external-sessions` 把上次扫描的历史会话存 localStorage (`antumi.external-sessions.v1`)：首帧即显示历史区/设置历史，连接后后台刷新（用缓存期间 loading 不遮列表；刷新失败保留旧列表）；② `boot-cache.ts` 把侧边栏会话/任务摘要存 localStorage (`antumi.boot-cache.v1`)，`useCore` 初始 state 直接水合，首帧显示侧边栏，core 连上后用权威列表替换并继续持久化；③ `window.__boot` 启动打点用于实测。
- 验证见 README 207 段。

## 0.22.3-lite.206 — 2026-12-17

- 用户：新建会话页「加一个历史会话，提前缓冲好，不然就等半天；设置里的历史会话也一样」。
- 预缓冲：`App` 连接后即 `useExternalSessionsWhen(true)` 在后台调 `sessionImports.list` 填 `useExternalSessions` 缓存（113 个外部会话 / 108 个可继续），不需要等打开页面再扫。
- 新建会话页（单聊）：在「外部智能体」下加「历史会话」区：复用 `resumableSessions` + `ResumableSessionList`，展示最近 3 个可继续的外部会话（接着聊），带「查看全部会话」直达 设置 → 引导 → 历史会话；打开页面即用缓存渲染，同时后台刷新。
- 设置 → 历史会话：先显示缓存列表，`loading` 不再遮住已有 sessions（`aria-busy` 标记刷新中）；连接后缓存已在，打开即见；仍保留搜索与全部列表。
- 变更：`App.tsx` 预加载；`ResumableSessions.tsx` 抽 `useResumableSessions` + `DraftHistorySessions`，Settings 改为缓存优先；`ConversationDraft.tsx` 插入区块；`resumable-sessions.css` 新增区块样式；三包 0.22.3-lite.206。

## 0.22.3-lite.205 — 2026-12-17

- 真机操作 3406d648：用户第一次点「重试」（17:13:35）仍失败、留下 pending stage ecb4b582（17:13:44 ended 但 launch_pending_at 未清）；随后我直接 RPC `conversations.continue`（17:14:41）因 start() 顶部先 recover 了旧 pending，这次成功 fallback：新 stage a9f1ba25 / provider session `df43c167-5109-4e68-ac98-4110f5c71b84` / session 84bfd28a…，handoff e1764ba8….md；DSH 回执确认交接。→ 204 的 5×50ms 清理等待太短：第一次重试的失败 stage 还没收尾，catch 就放弃 fallback 并抛错。
- 修：catch 清理循环改为 15s 截止（`while pendingLaunch && Date.now()<deadline`；await releasing 用 250ms race 防卡；每轮 daemon list + recoverPendingLaunch，pending 未清则 sleep 100ms）；清掉后 lost 重试 handoff。
- 真机把失败消息（ref 2b1e26d5…，attempt c6d95b31…）按原文用 RPC `conversations.send` 补发成功（ok:true，turn running）；待 DSH 回复后确认。

## 0.22.3-lite.204 — 2026-12-17

- 203 真机复现：失败 resume 后 `conversation_stages` 留下 `launch_pending_at` 的 stage（如 03eab1c6…，ended_at 已写但 pending 未清），仅轮询 `pendingLaunch` 永远不会清；handoff 重试仍被挡。
- 修：`start()` catch 在 `chat-session-lost` 时主动清理失败启动：`pendingLaunchReleases` 有则 await；否则 `daemon.request('list')` → `this.recoverPendingLaunch(id, sessions, Date.now(), true)`（内部 recoverLaunch：已退出→releaseFailedLaunch→discardFailedLaunch 清 pending；无记录→discardFailedLaunch）。最多 5 轮；清掉后取 `lost` 并重试 `startStage(..., lost)` → handoff。真机待验证。

## 0.22.3-lite.203 — 2026-12-17

- 202 真机复现：AcpDriver 已把 writer-held 标成 `sessionLost=true`，RPC 返回 `reason: chat-session-lost`，但 ConversationService 没有走到 handoff 重试、也未新建 stage。
- 原因：`startChat` 在打开会话失败时先 `markLaunchPending(stage.id, Date.now())` 再异步 `stopFailedLaunch/releaseFailedLaunch` 清理；`start()` 的 catch 同步检查 `this.store.pendingLaunch(id)` 仍为 truthy → 直接 rethrow，handoff 兜底被跳过。普通 missing-session 之前能兜底是因为收尾够快；DSH writer-held 时 pending 还在。
- 修：`start()` 的 catch 在 `chat-session-lost` 时先等待 `pendingLaunchReleases`（或轮询 pendingLaunch，最多 60×25ms≈1.5s）直到失败启动清理完，再取 `lost = latestStage(...).providerSessionId` 并重试 `startStage(..., lost)` → handoff。超过上限或 pending 仍未清则照旧抛错。
- 单测：`dsh-acp.test.ts` 10 passed（含 held→lost 与普通错误不误判）；typecheck 0；真机见 README 202/203 段。

## 0.22.3-lite.202 — 2026-12-17

- 用户截图：Curia 里发送消息报「Agent 没能以聊天界面启动：session/resume: session "session-65f209e7-8bb0-4f9d-8900-f5557857109b" is already owned by an active write handle」，消息发送失败。
- 诊断：
  - 该 Curia 会话 3406d648 是「导入外部 DSH 会话」：`session_imports` 把 DSH Desktop 的 `session-65f209e7…` 映射进来；继续时按原生恢复 `session/resume` 同一 provider session。
  - DSH 用 `session.lock` 路径派生的 Win32 命名信号量 `Local\dsh-session-lock-<sha256>` 做单写者锁（app.asar 里 `SessionWriteLease`；无持有者时 count=1，被持有 count=0）。枚举内核句柄确认持有者：**PID 31140 DeepSeek Harness.exe（DSH Desktop 的 dsh-desktop-host，08:55 启动）**，即导入源会话仍被 DSH Desktop 以写句柄持有；Curia 的 DSH 主机拿不到锁 → `SessionAlreadyOwnedError`。
  - Curia ACP 驱动只把 `/not found|not resumable|unknown sessionid/` 或 dialect `isSessionLostError` 视作 session lost；`already owned…` 不匹配 → 不走 `chat-session-lost` 的 handoff 兜底，直接把启动错误弹给用户。
- 修复：
  - `dsh-dialect.ts` 加 `isSessionLostError: /already owned by an active write handle|session\/writer-held/i` → ACP 驱动 `sessionLost=true` → chat-host 返回 `chat-session-lost` → ConversationService 捕获后 `startStage(..., lost)`：`resumable=false` → 打 handoff（含全部可见消息）→ 新建 DSH 会话继续，不再撞锁；DSH Desktop 的会话不受影响（不抢锁、不杀进程）。
  - `conversation-service.ts`：lost 交接时 note 注明「原会话已无法原生续接（可能正被另一个客户端占用），以下为交接记录」。
  - `dsh-acp.test.ts`：加 held→lost 与普通错误不误判两用例。
- 备份/版本/真机验证结果见下方最终记录。

## 0.22.3-lite.201 — 2026-12-17

- 用户裁图（`0.714 × 10^6 ÷ 78,000 ≈ 9.15 pmol`）问「有什么问题」。两处：
  1. **旧式数字**：200 把 text 块的拉丁/数字交给 Georgia；Georgia 默认 old-style figures，0/1 矮、4/6/9 上下伸，公式里高低不齐（`font-variant-numeric: lining-nums` 对 Georgia 无效）。→ text/plaintext/txt 块字体栈改为 `'Noto Serif SC', 'Times New Roman', var(--reading-font)`（Noto Serif SC 同时带等高数字与中文），加 `font-variant-numeric: lining-nums tabular-nums`；实测数字等高。
  2. **`10^6` 的 `^` 还是普通字符**（DSH 把公式写进 `text` 块，不是 LaTeX）。→ `ChatMarkdown` 的 text 类围栏渲染 `PlainFormula`：`^6`/`^14`/`^-3`/`^(-1)`/`^{-3}`/`^n`/`^{14}C` 变成真正的 `<sup>`（`-`→`−` 上标），`python` 等真代码块不动；`ChatContextMenu` 复制代码时把 `<sup>` 还原成 `^`（CopyButton 本来就复制原始 text），不在 DOM 里重复原文（避免 data 属性影响既有文本计数测试）。CSS `.chat-code sup` 0.72em / line-height 0 / vertical-align super。
- 测试：`ChatMarkdown.test.ts` 加 plain-text formulas 用例（5 个 sup、raw-code、python 不受影响）；typecheck 0；build ✓；真机验证数字字体 Noto Serif SC 等高、`10^6`→10⁶、`cm^(-1)`→cm⁻¹、`(mg/mL)^(-1)`→(mg/mL)⁻¹；截图 `201_fixed_digits_sup.png`。

## 0.22.3-lite.200 — 2026-12-17

- 199 真机复查仍是等宽：阅读样式 `@layer markdown-theme-guard` 里的 `.markdown-content :is(pre, code) { font-family: var(--mono) !important }` 是**分层 important**，按 CSS 级联规则压过任何未分层的 `!important`（这就是 198/199 规则命中却不生效的原因）。
- 修：把 text/plaintext/txt 围栏的阅读字体规则**放进同一个 `@layer markdown-theme-guard`**、紧跟 mono 规则之后（同层、更晚、特异性 0,3,2 > 0,1,1）→ 真机平台字体实测：text 代码块从 Geist Mono + Microsoft YaHei 变为 **Noto Serif SC（中文）+ Georgia（拉丁）**，与正文一致；块头 `text` 仍 Geist Mono；其它代码块/内联代码保持等宽。删除 199 的未分层规则，保留 198 的 data-language 标记；ChatMarkdown.test 15 passed。

## 0.22.3-lite.199 — 2026-12-17

- 198 真机复查：`data-language="text"` 与规则都匹配，但计算字体仍是等宽——阅读样式块里的 `.markdown-content :is(pre, code) { font-family: var(--mono) !important; }`（styles.css:11499）压过了 198 的规则。
- 修：text/plaintext/txt 围栏的阅读字体规则加 `!important`，并用 `var(--reading-font, var(--font))` / `var(--reading-size, 1em)`；特异性 0,3,2 高于 0,1,1 且在同一样式表末尾，胜出。真机平台字体：text 块从 Geist Mono + Microsoft YaHei → Georgia + Noto Serif SC（阅读字体）；块头 `text` 仍 Geist Mono。

## 0.22.3-lite.198 — 2026-12-17

- 用户截图（`text` 公式块）：「这是什么狗屎字体，给我换了」。实查（CDP `CSS.getPlatformFontsForNode`）：`text` 代码块实际用的是 **Geist Mono（拉丁）+ Microsoft YaHei（中文）**；而聊天正文用的是阅读衬线字体（`ui-serif, Georgia, …, Noto Serif SC, SimSun, serif`），所以公式里的中文像另一种字体，和上下文格格不入。
- 修复：`text` / `plaintext` / `txt` 围栏是纯文本/公式，不是代码：
  - `ChatMarkdown.tsx` 给 `.chat-code` 加 `data-language`（小写；如 `text`）。
  - `styles.css`：`:is([data-language='text'], [data-language='plaintext'], [data-language='txt']) pre / pre code` 用 `font-family: var(--font); font-size: 1em;` —— 与正文同一套阅读字体（Serif），块头 `text` 和复制按钮仍是等宽小字。
  - 真正的代码块（python/js/…）和行内代码继续使用等宽字体栈；`ChatMarkdown.test.ts` 加测 data-language 标记（text/plaintext/txt/Text/python/无语言）。
- 真机（debug 198，会话 2369aadc 的 `text` 公式块）：平台字体从 Geist Mono + Microsoft YaHei → 阅读衬线字体（Georgia + Noto Serif SC/SimSun）；与正文一致。截图 `198_text_serif.png`。

## 0.22.3-lite.197 — 2026-12-17

- 用户「其他类型的格式呢，都测试一下」：把 KaTeX/remark 的各种写法与 Markdown 结构过一遍真实管线（`markdown-format.test.ts` 24 tests + `markdown-math.test.ts` 16 tests，共 40），修掉探针发现的格式问题：
  - 行内公式统一用同行 `$$…$$` 输出（remark-math 按 inline 解析）：修复 `\(\$5\)` / `$\$10$` 等含 `\$` 的行内公式被 remark-math 拆坏；相邻 `\(a\)\(b\)` 用零宽空格分隔，不再连成坏 dollar span；多行 `\(…\)` 折叠换行为空格保持行内。
  - 货币不再误判：`$5，另一件 $10`、`$5和$10`、`$5-$10`、`$5 - $10`、`$5.00–$10.00`、`US$5` 逐个转义保留 `$`；后面真正的 `$x$` 仍正常渲染。
  - Markdown 转义方括号保留：`见文献\[1\]`、`\[注\]`、`\[0-9\]`、行首 `\[1\] 说明`、空 `\[\]` 不再被当公式；带明显 LaTeX（`\text`、`=`、`^` 等）的行内 `\[…\]` 仍渲染。
  - 裸环境自动包 `$$`：`aligned/align/align*/alignat/alignat*/alignedat/gather/gather*/gathered/equation/equation*/cases/dcases/rcases/matrix/pmatrix/bmatrix/Bmatrix/vmatrix/Vmatrix/smallmatrix/array/CD/split`（24 种实测 k=1/display=1/err=0）；`subarray` 裸用不支持，从裸环境表移出。
  - 裸 `\ce{…}` / `\pu{…}`（mhchem，`katex/contrib/mhchem`）自动包行内公式；硫酸、化学方程式、单位、表格/加粗/显示公式里都测过。
  - 显示公式保留容器前缀：列表（松/紧/有序/嵌套）里仍是 `<li>` 内 `katex-display`；引用块里仍在 `<blockquote>` 内且数学内容不带 `>`；`[!NOTE]`/`[!WARNING]` 告警内同样。
  - `\tag`/`\tag*`/`\boxed`/`\operatorname`/`\sqrt`/`\lim`/`\int`/`\binom`/`\vec`/`\hat`/`\overline`/`\overset`/`\stackrel`/`\color`/`\left`/`\right`/`\\[4pt]`/矩阵/分段函数、`\text{中文}`、`\% \& \# \_ \{ \}` 均 err=0。
  - 代码块/行内代码（含双反引号）、未闭合 `\[`/`\(`、普通 Markdown（1–6 级标题、粗斜删、CJK 强调、嵌套/任务列表、表格、告警、链接/自动/引用链接、代码高亮、原始 HTML 当文本、hr/换行/转义、流式不延迟公式）均保持；`FileMarkdown` 仍未接数学渲染。

## 0.22.3-lite.196 — 2026-12-17

- 用户截图：回复里的公式显示成 `[`、`\text{比活力 …}=\frac{…}{…}`、`]` 原文——聊天 Markdown 没有数学渲染，DSH 模型输出的 `\[…\]` / `\(…\)` 被当普通文本（`\[` 还被转义成 `[`）。
- 修复：
  - 依赖：`remark-math@6.0.0`、`rehype-katex@7.0.1`、`katex@0.16.47`（`packages/desktop`）。
  - 新 `markdown-math.ts`：解析前的 `normalizeMarkdownMath`，把代码块/行内代码/已有 `$…$`/`$$…$$` 之外的 `\[…\]` → `$$` 块、`\(…\)` → `$…$` 行内；正确跳过 `\left[`、`\\` 换行、`\text` 等转义；叶节点代码保持原样。
  - `ChatMarkdown.tsx`：`chatRemarkPlugins` 加 `remarkMath`；`rehypePlugins = [rehypeHighlight, rehypeKatex]`；流式未完成时也保留 `rehypeKatex`（`katexOnly`），只延迟语法高亮；正文先 `normalizeMarkdownMath`。
  - `main.tsx` 引入 `katex/dist/katex.min.css`；`styles.css` 追加 `.katex` 字号、`.katex-display` 居中可横向滚动、错误颜色等。
  - `markdown-math.test.ts`：转换与 KaTeX 渲染测试（显示/行内/代码不改/`\left[`/已有 `$$`、`$`）。
- 说明：`FileMarkdown`（文件预览）暂未接入数学渲染，本次只修聊天回复的格式。

## 0.22.3-lite.195 — 2026-12-17

- 用户 195×201 右缘裁切：堆叠缝右端模块角是**直角**（贴边 dock 旧规则把右圆角清零，源顺序压过 191），与左端圆角不对称。
- 修：更高特异性规则把 framed dock 内每个模块四角统一 14px（最大化仍直角）。缝仍为玻璃 + 单线。

## 0.22.3-lite.194 — 2026-12-17

- 193 真机复查：横缝已是玻璃，但缝里出现三条平行线——上模块底边框、缝中央分隔线、下模块顶边框。竖缝只有一条线，横缝也应当只有一条。
- 修：`data-framed` 下堆叠 dock 首模块去底边框、末模块去顶边框，缝中仅保留分隔线。

## 0.22.3-lite.193 — 2026-12-17

- 用户 566×70 横条：堆叠 dock 两模块之间的 12px 缝是**白色**带一条横线（dock 容器自带 `var(--surface)` 白底从缝里透出来），而竖向缝是玻璃灰。「这些页面就是模块，不要出现这种白色的」。
- 修：`data-framed` 下 `.utility-workspace > .utility-panel-dock { background: transparent }`，缝透出与竖缝同一块玻璃；模块卡片自身白底不变。

## 0.22.3-lite.192 — 2026-12-17

- 191 真机复查：缝有了、两卡圆角有了，但缝中央的细线没画出来——styles.css 里「非悬停隐藏分隔线」的规则带两个 `:not()`，特异性压过 191 的常显规则。补一条同结构更高特异性的常显规则，缝中 1px `var(--border)` 全高细线恢复（与参照条一致）。

## 0.22.3-lite.191 — 2026-12-17

- 用户参照条（100×1318）：两张圆角白卡、12px 玻璃缝、缝中央一条 238 细线、两卡顶栏线同高同粗。「回退！我让你改成这样！所有地方！」——回退 190 的贴边 dock 改法（它留下主卡直角 + dock 圆角的错角，以及早先的双竖线），把 dock 恢复成与检查器同规格的独立圆角卡片。
- `window-frame.css` lite.191（仅 data-framed）：workspace 分隔缝恢复 12px 且缝中 `::after` 常显 `var(--border)` 全高细线；dock 打开时主卡（split/草稿/讨论/空态/看板/管理/设置）右上右下恢复 14px 圆角；dock 内每个面板去掉左边框、四角 14px；最大化 dock 仍直角铺满。堆叠 dock 面板之间沿用 12px 缝 + 横向细线。终端内框保持 190 的无边框。

## 0.22.3-lite.190 — 2026-12-17

- 用户 44×938 竖缝截图：主卡片和右侧终端 dock 交界处是两条相距约 8px 的灰色竖线，中间夹一条白缝。定位：`.terminal-panel.side-panel` 自带的 1px 左边框（dock 的边界线，rgb238），加上 dock 内 `.terminal-panel-body` 8px padding 后的 `.terminal-frame` 又有整圈 1px 圆角边框（第二条全高竖线）；两者之间的 dock 白底就是白缝。
- 修复（`window-frame.css` lite.190，仅 `data-framed`）：右侧 dock 内 `.terminal-frame { border:0; border-radius:0; box-shadow:none; }`，保留 dock 自身那一条边界线和终端内容的内边距；终端提示符位置不变。其它 dock 面板及终端在任务内的使用不受影响。

## 0.22.3-lite.189 — 2026-12-17

- 188 自查：把「外部智能体」做成直接子级全宽栏后，文字落到卡片左缘 12px，而选项卡片仍在居中的阅读列里，标题/分组名和选项左边不齐；草稿正文的横向节奏反而断了。
- 189 修正：分段标题留在居中阅读列内（「外部智能体」「开发小队」与选项外缘同一条左边线），自身占一整行 49px；横线改由卡片 `::after` 从左圆角内侧拉到右圆角内侧——仍是与顶栏同色同粗的全宽线，段落位置与正常会话的次级栏一致。有顶栏的草稿页滚动列顶部 padding 归零，让次级栏紧贴顶栏（线距 49px），选项网格保留原来的 `padding-top:6px`；profile 复用草稿不变。

## 0.22.3-lite.188 — 2026-12-17

- 用户截图「新建会话」页：上一轮只统一了已有会话/检查器/dock 的顶栏，把新建单聊/群聊草稿页漏了。草稿页的标题和「单聊/讨论」还在滚动表单列里（顶部有很大的空白）、没有顶栏线；「外部智能体」下仍是一条只在内容列宽度内的内缩下划线，和旁边终端头部的通栏细线完全不是同一种节奏。
- 单聊草稿（`ConversationDraft.tsx`）：标题 + `DraftModeSwitch` 移到卡片顶部的 `<header class="detail-header conversation-header chat-draft-heading">`，直接套用 187 的 49px / 12px / 1px `var(--border)` 全宽顶栏；「外部智能体」移到同一层做成匹配的全宽第二栏，卡片滚动区只保留选项与提示。沿用配置的 profile 草稿结构保持不变。
- 群聊草稿（`DiscussionDraft.tsx`）：同样把「新建会话 + 讨论模式」与「开发小队」抬成两条同规格的头部栏，主体表单/成员设置仍在原滚动区。
- 样式（`window-frame.css` lite.188）：草稿顶栏标题单行省略、模式切换右侧对齐不变；第二栏高 49px、左右 12px、`1px solid var(--border)` 通栏；有顶栏的草稿页把滚动区的顶部 6vh–52px 留白收回，正文从最后一条线下方 16px 开始（与正常会话正文一致）。

## 0.22.3-lite.187 — 2026-12-17

- 用户截图（窄对话栏 + 小助手检查器 + 右侧 dock）：相邻卡片的分隔线深浅不一（233 / 238）、高低不齐（对话栏头部换行后明显更低），小助手内部两条横线的间距也不同。
- 线色统一：所有中性结构分隔线统一使用主题的 `var(--border)`。`conversation-workspace.css` 的 8 处 9% 混色、协作/任务/团队/设置/搜索面板各自的 `--*-line` 变量、顶栏与输入区的小竖线全部归到同一 token；焦点、警告、危险、选中态和交互控件轮廓保留语义色。
- 头部节奏统一：`data-framed` 下对话标题栏、检查器标签栏、小助手「新对话」栏、右侧 dock 的终端/浏览器/文件/Git/端口共用 49px 高、12px 左右内边距、同一条从卡片左缘拉到右缘的 1px 底边；对话标题栏不再被父级 padding 顶下去，标题过长时单行省略、工具按钮不再折成第二行；小助手内两条线相距同为 49px。停靠检查器的透明边框改成 0 宽，消除相邻卡片顶边的亚像素错位。

## 0.22.3-lite.186 — 2026-12-17

- 用户放大检查器卡片左下 R 角（灰玻璃 220 / 深灰弧边 212 / 卡片白 255）：那是 `.side-panel` 的 `box-shadow: 0 8px 24px rgb(0 0 0 / 8%)` + `1px var(--border)` 边框在透明玻璃接缝上画出的深灰毛边，左右两张卡片因此不对称（对话卡片无阴影/无边框）。
- 修复：`data-framed` 下 `.conversation-split .side-panel`、`.terminal-body > .side-panel` 追加 `box-shadow: none; border-color: transparent;`（只对停靠的检查器/侧栏面板；不动 185 的线、透明底、14px R 角）。卡片边缘现在直接 白 255 ↔ 玻璃 220 抗锯齿过渡，不再有 212 的深灰弧带。

## 0.22.3-lite.185 — 2026-12-17

- 用户：「不是去掉那个线！」+「还有就是把底色的白色去掉」：
  - 回退 184：恢复 `.side-panel-separator::after` 的拖动线（`content: ''`、base #eee、hover 灰色高亮）与检查器 `box-shadow`；接缝回到 183 的线+圆角。
  - 去掉主区底色的白：native 半透明模式下 `.conversation-split` 原 `background: var(--bg)`（#f8f8f8 不透明近白，填在卡片圆角之间的缝隙/喇叭口里，与上方/下方 225 的玻璃框明显不同）改为 `transparent`；缝隙与圆角外露出的现在是和标题栏/状态栏同一块 native 玻璃（用户 59×50 底部图 + 60×56 顶部图里 248 的白底 → 变为框体灰）。白色内容卡片（对话/检查器）保持白色。

## 0.22.3-lite.184 — 2026-12-17

- 修「这个地方处理的不行」（检查器/分栏与对话之间、紧邻状态栏的底部接缝）：
  - `.side-panel-separator::after` 不再绘制：`content: none`。去掉从顶到底、在底部圆角漏斗里像「柱子/滴」一样插到状态栏的 2px 拖动线（hover 时的灰条也一并消失）；12px 间隙、拖动热区、`col-resize` 光标、title、键盘 focus ring 都保留，左右拉宽仍正常。
  - `data-framed` 下 `.conversation-split .side-panel` / `.terminal-body > .side-panel` 追加 `box-shadow: none`：检查器不再向底部间隙和状态栏投下 8px 阴影，左右两块 R 角卡片在底部对称、干净收口。
  - 183 的「所有主窗格四角 14px R 角」保留。

## 0.22.3-lite.183 — 2026-12-16

- 「把这个软件都变成R角，无论哪个角」：窗格/分栏再也不是只有靠窗外的角是圆角：
  - `styles.css`：`.conversation-view` 基础 `border-radius: var(--radius-lg)`。
  - `window-frame.css` 追加：
    - `data-framed` 下所有 `.conversation-view`（含 `.conversation-split` 里挨着检查器/分栏的那一列）四角 14px；并 `overflow:hidden` 让白底/滚动条被圆角裁剪。
    - `.workspace > .utility-panel-dock` 补上左上/左下 14px（原来只有右侧两角）。
    - `.conversation-split .side-panel` 与 `.terminal-body > .side-panel`（检查器/讨论成员/TaskInspector 等）四角 14px（原来 10px，也已是 R；统一到 14 与对话列一致）。
  - 复现确认：打开会话「@通用团队…」点开检查器（4 项待办）后，`.conversation-split` 内 `.conversation-view` 宽 643，原 `border-radius:0`（右边两角是直角）→ 修后四角 14px；右侧 `.inspector-panel` 原 10px → 14px；中间 12px 的 `.side-panel-separator` 间隙保留。
  - 182 的「去掉侧栏拖动条线 / 树引导线 / 回退滚动条」保留；按钮去 press 缩放、运行中改模型/权限保留。

## 0.22.3-lite.182 — 2026-12-16

- 「算了去掉那根细线吧；我说的是拉左右的那个条，不是滚动条」：
  - 侧栏宽度拖动条（`sidebar-resizer`，拉左右的 9px 热区）不再画任何可见竖线：删除 `::after` 基础/悬停/focus/拖拽高亮规则；拖动热区、`col-resize` 光标、键盘 ←/→/Home/End 调宽、双击复位、title 提示都保留，键盘 focus 改为淡 focus 外框。不再在白色面板圆角旁出现那根细线。
  - 项目分组树引导线（`li::after` / `.conversation-group-title::after`）去掉：`--guide-ink: transparent`（181 的 accent 混色不再显示）。
  - 回退 181 的侧栏滚动条 overlay（用户说明不是滚动条，恢复原全局滚动条样式；不改滚动条）。
  - 保留：180 的按钮去 press 缩放、运行中改模型/权限、其它分隔条（side-panel/stacked/file-editor）中性 hover。

## 0.22.3-lite.181 — 2026-12-16

- 侧栏会话列表滚动条改成 overlay：平时 thumb 完全透明（不再在白色面板圆角旁留一截灰色短条），鼠标悬停/键盘聚焦侧栏时才出现，宽度 8px（可见 4px 圆角细条），颜色由 `--text` 18% 派生、随主题/明暗/前景变化，悬停滑块加深到 30%；`sidebar-navigation.css`。
- 项目分组里的树引导线（`li::after` / `.conversation-group-title::after` 的 `--guide-ink`）从 `var(--border)`（暖橙主题下近白，在灰色毛玻璃侧栏上很突兀）改为 `color-mix(in srgb, var(--accent) 38%, transparent)`：低透明度陶土色细线，跟着当前主题强调色/配色/明暗/自定义强调色自动变化。
- （上一轮 180 对 sidebar-resizer / side-panel-separator / stacked-panel-separator / file-editor-resizer 的 hover 线改中性仍保留；用户澄清「太突兀」还指图一的短灰条与图二的近白引导线，这轮已按用户选择处理。）

## 0.22.3-lite.180 — 2026-12-16

- 运行中也能改配置：
  - DSH 的模型/推理强度选择器在回合运行中不再禁用；DSH ACP 的 `session/set_config_option` 明确「从下一个模型步骤生效」，驱动放行（仅对 `optionsWhileBusy` 的 agent，DSH 打开该能力），权限模式也可在运行中切换。
  - DSH 运行时（`@antumi/dsh-runtime`）去掉「回合运行中不能切模式」的旧拦截：`permissionPresets.set` 会更新后续工具调用的 sandbox/approval 策略，`planMode.set` 在回合中自动排队到下一个步进边界；`AcpDriver` 对 `optionsWhileBusy` 的 agent 放行繁忙时 setOption。
  - 前端：DSH 运行中允许模型/强度/权限 picker；模型菜单目录运行中也保持加载；非 DSH 且不支持 optionsWhileBusy 的 agent 保持原行为（回合结束后才能改）。
- 分隔线/拖拽条 hover 高亮从全高橙色 accent（太突兀）改为中性细线（`color-mix(text 20%)`，2px）：侧栏 resizer、侧面板/堆叠面板 separator、文件编辑器 resizer 同步；focus 环也改中性。

- 移除按钮按下时的下沉/缩小动画（这是 161/175 自己加的动效 polish，属于私货）：删除 `workbench-motion.css` 的 `.icon-button/.tool-button:active { transform: scale(.94) }`、`.chat-picker-chip:active { transform: scale(.95) }`、`.button:active { scale: .98 }` 与原本就有的 `.button.primary:active { scale: .98 }`；同时去掉对应 transition 里的 `transform`/`scale`（`primary-controls.css` 的 `transform 90ms` 也去掉）。按钮 hover/选中仍保留底色过渡，点击不再位移或缩放。

## 0.22.3-lite.179 — 2026-12-16

- 按 Enter 发送后输入框不再变色：移除 `.chat-input-card[data-working]` 把边框染成 `--status-running` 蓝色的规则（含非 Windows 的旋转光晕，因为同样会改变边框颜色）；输入框边框保持中性。
- 发送与停止按钮共用同一套颜色（`--send-bg` / `--send-fg` = accent / accent-text，work 调色板同步），Enter 后只是箭头变成方形停止图标，不再从强调色圆钮变成灰底黑块。不透明度/禁用态保持原逻辑。
- 修复「滚动整个窗口上移」：`html, body` 固定 `overflow: hidden`，每个面板只能滚自己的滚动区；此前只有非最大化的透明窗 `#root` 裁剪兜底，最大化或关闭透明侧栏时滚轮会把整个 `.app` 滚上去（caption 固定不动，看起来像顶部被切）。request-popup 的 `body { overflow-y:auto }` 仍覆盖。
- PDF 预览从「一次只能看一页」改为连续多页滚动：所有页面按当前缩放排成一列（`.document-pdf-pages`），只渲染当前页 ±2 的 canvas/text layer，滚动实时更新当前页与工具条页码；上一页/下一页、目录跳转、搜索跳转统一滚动到目标页；缩放/宽度变化时清掉旧画布并重新锚定当前页；搜索高亮跨已渲染页应用，只有搜索步进才滚动到命中，手动滚动不再弹回。`.document-pdf-paper` 由 flex 居中（去 margin auto）。

## 0.22.3-lite.178 — 2026-12-16

- 修复最大化按钮点不动：透明无边框窗口上 Electron 的 win.maximize() 只把窗口拉到工作区大小，不进入 WS_MAXIMIZE，isMaximized() 一直为 false，标题栏按钮永远显示「最大化」且再次点击无效。现在经 native helper 调用 ShowWindow(SW_MAXIMIZE/SW_RESTORE)，Electron 能正确感知最大化状态、按钮切换为「还原」并可再次还原到原尺寸/位置。
- 修复浏览器里打开下载等浮层时整个页面消失：原生 WebContentsView 必须让位给浮层，之前直接隐藏后浏览器区域全白。现在隐藏前用 capturePage() 抓取页面最后一帧，在浮层后面以冻结画面继续显示（所有 useOccludesBrowser 浮层/对话框通用），关闭后原生页面无缝接回。
- 把 Curia 花体缎带标放回品牌区：与「Curia」字标组成一个 lockup（标题栏不再有另一个浮动的重复标）。

## 0.22.3-lite.177 — 2026-12-16

- 透明窗口圆角收尾：fixed caption 不受 #root overflow 圆角裁剪，导致顶部两角仍方；caption 自身增加 10px 顶部圆角和 overflow，与 #root 底部圆角组成完整外轮廓。隐藏 caption 的重复 Curia mark（下方 window-brand 已显示名称/图标）。

## 0.22.3-lite.176 — 2026-12-16
- 委派标题不再包含模型/厂家前缀，只显示实际任务；已有自动标题可批量清理。
- 小助手 inspector 删除“委派记录”文字；移除有标题时 tab 30px、平时32px 的特殊规则，所有 tab 固定32px高、统一padding和居中，点击区域一致。

- 修统一导航悬停后仍不显示：tooltip-layer 的 allowed() 曾直接排除 sidebar-navigation-items（旧假设这些按钮有原生 title），sidebar-navigation.css 也强制隐藏 CSS fallback；两处旧排除均移除。智能体/任务/会话/置顶智能体现在真正使用全局黑色 top-layer 提示，无 popover 时也保留 CSS 提示。

## 0.22.3-lite.175 — 2026-12-16
- 完全访问不再反复弹网站审批：askHost 在 permissionMode=bypass 时直接返回会话级允许（委派子会话已验证继承 bypass），并使用浏览器既有的会话缓存；请求批准/自动批准仍保留网站白名单审批。
- 通用 hover 状态也统一：tool/icon/chat-picker/menu/侧栏搜索与＋/顶栏新建/保持唤醒/Worktrees 普通悬停均用 --fill，展开/选中用 --fill-2；补齐置顶智能体菜单打开态，过渡统一含背景/文字/边框/transform，禁用和危险/语义色变体不被覆盖。
- 委派子会话自动命名：创建时以“成员名 · 实际 instruction”生成并锁定标题，不再用所有子会话相同的“这是一个由主会话委派的子任务…”系统前言；共享目录和 worktree 委派均生效。
- 半透明侧栏失焦不再变实色：Windows Acrylic/Mica 在窗口失焦时会降级为实色；改用 backgroundMaterial:none 的常驻透明层，22px backdrop blur + 135% saturate 提供玻璃感，不透明度滑杆保持不变。恢复 10px 外轮廓圆角，最大化/全屏为直角；保留 thickFrame 缩放与 caption 状态修复。
- 统一导航悬停格式：智能体/任务/会话/设置/置顶智能体不再混用“无提示、系统原生 title、Curia data-tooltip”，全部使用同一黑色 Curia 浮层并从图标右侧出现；提示包含未读/待处理状态，背景/圆角/选中态/过渡继续共用 primary-controls 令牌。

- 讨论 UI 与单聊统一：UserPost（讨论主题、用户追问、转为新话题）不再渲染橙色“我”头像、粉色描边气泡和尾巴，直接复用 ConversationChat 的 `.chat-user` 灰色圆角消息、相同 padding/圆角/行高/宽度；保留 @成员高亮、图片/文件附件、Markdown/凭据保护与复制操作。成员发言和讨论流程不变。

## 0.22.3-lite.174 — 2026-12-16

- 修自动会话标题暴露 `[@通用团队](antumi://squad/...)` 内部链接：初始标题本已用 plainTeamMentions 转可读名字，但 DSH 自动标题根据原始消息重写时只截断 40 字，把链接截成半段。cleanConversationTitle 现在先调用 plainTeamMentions 再做清洗/截断；完整链接与旧版本已经截断的链接都只保留 @团队名，后续正文也保留。补完整/截断链接回归测试。

## 0.22.3-lite.173 — 2026-12-16

- 修 @ 提及吞掉已有正文：先写好一段话，再把光标移到开头输入 @（可带查询字）并从菜单选团队/智能体等，mentionQuery 原先把光标后面的整段非空白文字也算进替换范围，导致选完只剩提及芯片、已写文字被删。现在替换范围严格截止到光标，只替换 @查询词；插入后的空格与后续正文完整保留（例如「我在这里打字」前 @通用团队 → 「[通用团队] 我在这里打字」）。补单测覆盖。

## 0.22.3-lite.172 — 2026-12-16

- 修团队详情/编辑页显示旧配置：SquadEditor 的未保存草稿只按团队 id 记忆，外部更新团队（例如 RPC 修改通用团队）后，列表已显示新成员，但点「详情」时旧的 5 个 Codex 草稿仍被恢复。草稿现在记录 baseUpdatedAt；服务端 updatedAt 变化时草稿自动失效并被丢弃，详情页不再自动进入旧编辑态，按最新团队展示。

## 0.22.3-lite.171 — 2026-12-16

- 排除 Acrylic 玻璃边框持续闪烁：撤回 frame:false + transparent + thickFrame 的不稳定组合，恢复原生 Windows frame / DWM R 角 / Snap / 缩放，保留 Acrylic 背景模糊、统一侧栏材质和可调不透明度滑杆。
- 修最大化后 caption 仍显示“最大化”而不能还原：caption 状态新增 data-caption-maximized，并同时监听 resize/restore，Snap/最大化后也能更新还原图标。

## 0.22.3-lite.170 — 2026-12-16

- 半透明侧边栏改为玻璃材质并可调：原生背景使用 Acrylic 提供模糊（不再是无模糊的纯透明），侧栏/标题栏/工具栏/底栏继续共享统一 tint；设置→外观新增「侧边栏不透明度」20–95% 滑杆，默认 52%，拖动实时改变透明层并持久化，关闭半透明时禁用。主题导入/导出、恢复默认和外观重置均包含该字段。

## 0.22.3-lite.169 — 2026-12-16

- 改为真正的逐像素半透明：Mica 按微软定义是只采样桌面壁纸的 opaque material，不能保证实时透出桌面/后方窗口；受控透明构造路径改用 `backgroundMaterial:'none' + transparent:true + frame:false`，统一 52% CSS 玻璃色直接叠在桌面/后方窗口上。显式 `thickFrame:true` 锁定原生边框/阴影/边缘缩放契约，单测同步。

## 0.22.3-lite.168 — 2026-12-16

- 完成 Windows 原生透明窗口条件：Electron 文档说明 transparent 在 Windows 只有 frameless 才生效；受控 Mica 构造路径现在同时传 `frame:false`（Curia 本就有自定义 caption，thickFrame 默认保留边缘缩放/Snap/阴影），不再只是 titleBarStyle hidden + 原生 frame。同步构造参数单测。
- 半透明 caption 覆盖不再依赖 `.app[data-framed]`：工具面板最大化导致 unframed 时也不会恢复成独立实色标题带；用 data-windows-caption 提升优先级，仍能压过 window-frame.css 的 framed 实色规则。

## 0.22.3-lite.167 — 2026-12-16

- 统一真正的半透明框架材质：原生透明路径不再叠加左右不同的暖橙径向渐变（它会让侧栏/顶栏/底栏颜色随位置变化），改为 52% palette-bg + 48% 透明的一层均匀玻璃；sidebar/list/nav 继续保持透明，透出同一材质。Windows 顶部 caption 原来在 .app 外单独刷实色 --bg，现也使用相同半透明填充，不再是一条独立的白色标题栏。

## 0.22.3-lite.166 — 2026-12-16

- 按用户要求统一半透明侧边栏与周围窗口框的颜色：之前 sidebar-navigation 用 30% 玻璃、sidebar-conversations 用 64% 的浅色层、settings-nav 用 surface 64%，叠在框架渐变上会偏浅/偏白，和顶部/边框不一致。现在 `--sidebar-glass / --sidebar-page-glass / --sidebar-list-glass` 全部为 transparent（原生与回退路径一致），侧栏/对话列表/设置导航直接透出与顶栏、外框同一层的 `.app` 渐变玻璃，不再多一层泛白材质。

## 0.22.3-lite.165 — 2026-12-16

- 半透明侧边栏真正的窗口级修复：CDP 确认 lite.164 的 `.app` 多层背景 alpha 为 0.30/0.06 的半透明，但 BrowserWindow 未以透明窗口创建，Chromium 下面垫着实色导致桌面/壁纸颜色透不出来（只是暖色渐变）。createSidebarWindow 现在加 `transparent: true`（连同 backgroundMaterial mica 与 #00000000）；同步单测构造函数参数。真透明后侧栏的暖橙渐变叠在桌面/Mica 上，能看到桌面颜色。

## 0.22.3-lite.164 — 2026-12-16

- 修真正的半透明侧边栏根因：window-frame.css 里 `:root:not([data-backdrop]):has(.app[data-framed]) :is(.app[data-framed], .windows-caption) { background: var(--bg) }` 与玻璃规则同为 (0,6,0) 但后加载，把 `.app` 的渐变玻璃背景覆盖成实色 #F8F8F8；原生/回退路径其实都没显示。给 translucent-sidebar.css 的两条 `.app` 背景选择器加 `html:root` 提升优先级（0,6,1），保留 Mica 透底 + 可见的暖橙径向渐变玻璃；实测 computed backgroundImage 恢复 radial-gradient、像素出现暖色层次。

## 0.22.3-lite.163 — 2026-12-16

- 修：设置→外观的「半透明侧边栏」开着却看不出任何效果。原生 Mica 路径只铺了一层几乎与背景同色的线性蒙版，Mica 在本机表现为纯色时侧边栏像素仍是 #F8F8F8；现在原生路径也叠上暖橙派生径向渐变 + 半透明侧栏材质（保留 Mica 透底），开关打开后侧边栏立即出现可见的渐变玻璃与通透层次，关闭仍固态。

## 0.22.3-lite.162 — 2026-12-16

- 动效补齐（二，仅界面动效开启时）：模型/权限/项目等 chat-picker 触发按钮、图标按钮、工具栏工具按钮的 hover/选中底色与颜色有 130ms 缓动；图标/工具按钮按下轻微 scale(.94)，普通 .button 按下 scale(.98)；文本输入框聚焦时边框颜色 140ms 淡入。仍保持关闭动效时全部即时。

## 0.22.3-lite.161 — 2026-12-16

- 动效补齐（仅在界面动效开启时生效，reduced-motion 自动关闭）：模型/推理强度选择器里，推理强度 chip 的 hover/选中/边框/文字颜色有 130ms 缓动，按下时轻微 scale(.95) 反馈；上下文菜单行 hover/焦点底色有 120ms 淡入过渡。不影响菜单弹出定位与直接拖拽。

## 0.22.3-lite.160 — 2026-12-16

- 权限菜单按用户反馈调整：撤掉 lite.159 的粗体（恢复普通字重），保留说明小字已去掉；同时把权限菜单的框改窄（compact 选项标记 → 最小宽度 250px 降到 132px，按内容自适应）。

## 0.22.3-lite.159 — 2026-12-16

- 按用户要求精简权限模式菜单：去掉每个选项下面的说明小字（先制定计划… / 越界前询问 / 项目内自动… / 不受沙箱限制…），选项名称改为粗体。permissionOptions 统一带 bold 并清空 description，ChatPicker 的选项标签支持 bold（font-weight: 700）。

## 0.22.3-lite.158 — 2026-12-16

- 按用户要求去掉模型菜单「推理强度」里的「关闭（off）」选项：ChatModelPicker 不再显示 off 档（同时不再把 off 当作当前档显示或据以免关闭菜单）；历史回复头与小队的模型摘要也不再显示「关闭」。

## 0.22.3-lite.157 — 2026-12-16

- 修：DeepSeek Harness 会话每轮自动标题都失败（日志 `conversation title generation failed dsh takes no one-off requests`），侧栏标题停留在整条首消息。现在 DSH 原生会话用首条用户消息的首个非空行作为标题（仍由标题逻辑清洗、限 40 字），其它智能体仍走原来的 quick 标题生成。

## 0.22.3-lite.156 — 2026-12-16

- 修：新建会话选 DeepSeek Harness 后一直「正在读取模型...」。DSH 原生模型目录探测改从 session/new 的 configOptions 读取（带上用户自己的 DSH desktop patch，把 Kimi/Qwen 等个人服务商也纳入，分组名保留）；不再用已不应答的 `_antumi/models` 探测。超时提高到 30 秒。

## 0.22.3-lite.155 — 2026-12-15

- 修：lite.134 的「运行中 StageDivider 用当前模型」在真机上没生效——子组件用 useCore 选择器读 conversations[id].chat.turn 不会随时更新；现在把对话 prop 的当前 turn 状态通过 ChatAgent context（liveTurn）传下去，运行中/等待中会显示这一轮正在用的模型，而不是上一轮快照。

## 0.22.3-lite.154 — 2026-12-15

- 修：Codex 由 CLI 自行开始的轮次（后台子 Agent/命令回报，无本地 turn 记录，turn:result-N）也记录实际运行的 model/modelId/effort 快照（取结束时的 current，Codex 回合中不允许改模型），这类自动轮结束后顶部 stage 分隔行不再跳回上一轮的旧模型。

## 0.22.3-lite.153 — 2026-12-15

- 修：小队（Squads）里旧的 DSH 成员残留 Curia `modelProvider` 时，模型目录/选择不再按旧服务商取（组件内归 null，走本机 catalog）；新建/添加 DSH 小队成员也不再继承 `defaultProviders['dsh']` 的旧 Curia 服务商。

## 0.22.3-lite.152 — 2026-12-15

- 修：委派对话框（AgentDelegation）对 DSH 目标忽略旧的 Curia `modelProvider`（直接目标 / 绑定角色 / 团队成员的旧值都归 null）——`useProviderCatalog`、`DiscussionModels` 的 selection、实际 `agentCalls.dispatch` 的 `modelProvider` 都按 DSH 本机配置走，不再显示旧服务商模型。

## 0.22.3-lite.151 — 2026-12-15

- 修：编辑旧的 DSH 角色（其配置里残留 Curia `modelProvider`）时，模型目录/模板不再按旧服务商取（provider 归空），保存时清掉旧 `modelProvider` 及 `["antumi-…` 旧模型/effort，避免模型菜单空白或列出旧服务商模型且无法清除。

## 0.22.3-lite.150 — 2026-12-15

- 修：`DiscussionModels`（角色/小队/讨论成员/委派里的 DSH 模型菜单）不再列出 Curia 服务商，也忽略选择里遗留的 `modelProvider`；DSH 只按原生 catalog 显示模型，用户重新选模型后会清掉旧的 provider 值。

## 0.22.3-lite.149 — 2026-12-15

- 修：小队成员编辑表格的列对齐——服务商列只在有非 DSH 成员时显示（表头、data-provider、行占位一起控制）；纯 DSH 小队不再多出空表头，混合小队里 DSH 行留一个空占位格，后面的模型/能力列不再错位。

## 0.22.3-lite.148 — 2026-12-15

- 修：新建任务对话框对 DSH 忽略偏好里残留的默认 Curia 服务商（defaultProviders.dsh）或来源提议的 modelProvider，也不再把这个旧 id 写进新任务的 launch——新建 DSH 任务走本机配置。

## 0.22.3-lite.147 — 2026-12-15

- 修：任务启动路由 `taskLaunchProvider` 对 DSH 不再使用旧任务里存的 Curia `modelProvider`（providerId 一律 null）——避免旧任务显示「服务商不可用」/卡在 onProvider 校验（而服务商选择器已对 DSH 隐藏、用户无法清除），其模型目录也走 DSH 本机原生目录。

## 0.22.3-lite.146 — 2026-12-15

- 修：Claude Code 的后台恢复轮（resumed turn，子 Agent/后台命令回报触发的自动轮）也记录它实际运行的模型/推理强度快照（补 `...this.turnSnapshot()`），避免这类轮次运行/结束后顶部显示旧模型。

## 0.22.3-lite.145 — 2026-12-15

- 改：终端对自动 DA 应答（`ESC[?…c` / `ESC[>…c`）的过滤只作用于终端画面刚刚创建/重新显示后的前 3 秒（隐藏→显示后的 `[?1;2c` 污染发生在这期间）；之后 vim、tmux 等程序发出的合法 DA 探测仍会被正常应答。

## 0.22.3-lite.144 — 2026-12-15

- 修：DSH 不再在任何对话框里显示 Curia 服务商选择——公共 ProviderPicker 对 dsh 不渲染；同时 TaskLaunchDialog / NewTaskDialog / AgentProfileEditor / Squads / DiscussionMemberForm 这些自己画「服务商」标签的调用处也对 dsh 隐藏整行（不再留空标签）。新建任务/团队/角色/讨论成员/委派/助手面板等处的服务商只对其它 Agent 显示。

## 0.22.3-lite.143 — 2026-12-15

- 回退 lite.142 在 ProviderPicker 里单独隐藏 DSH 的做法：几个对话框自己在外层渲染「服务商」标签，组件返回 null 会留下空标签。ProviderPicker 恢复原样；DSH 旧服务商由核心忽略（lite.141）与已修复的聊天/handoff 入口处理。要隐藏这些对话框里的服务商项需要同时改各调用处的标签，后续再做。

## 0.22.3-lite.142 — 2026-12-15

- 修：所有使用 Curia 服务商下拉的地方（新建任务、任务启动、团队/小队、角色编辑器、讨论成员、委派、助手面板等）对 DeepSeek Harness 都不再显示服务商选择——DSH 只用它自己的配置；底层创建也已忽略旧的 modelProvider（lite.141）。

## 0.22.3-lite.141 — 2026-12-15

- 修：核心创建 DSH 会话时忽略旧入口（任务/团队/角色等）仍然传入的 Curia `modelProvider` 与 `["antumi-…` 旧模型/推理强度——不再报「服务商不可用」，新会话也不会记着无意义的服务商而实际跑本机默认。

## 0.22.3-lite.140 — 2026-12-15

- 修：handoff 目标是 DeepSeek Harness 时永远不继承/不携带 Curia 服务商（`handoffProviderId` 对 dsh 返回 null），模型菜单和发出的 handoff 选项都按 DSH 本机配置走——之前从带 custom-1da404 的旧会话切到 DSH 时可能继承旧服务商、显示 provider 不可用或带上无意义 modelProvider。

## 0.22.3-lite.139 — 2026-12-15

- 修：从旧的 DSH-on-provider 会话点「发送到新会话」不再把旧 Curia 服务商 / `["antumi-…` 旧模型值带给新会话（之前可能报服务商不可用，或新会话实际被静默改用本机默认却仍记着旧服务商）。

## 0.22.3-lite.138 — 2026-12-15

- 修：Pi 会话也按轮记录实际使用的模型/推理强度（turn 项写 model/modelId/effort 快照）。至此 DSH(ACP)、Codex、Claude Code、Pi 四类驱动的历史回复模型标注都会按各自那一轮显示。

## 0.22.3-lite.137 — 2026-12-15

- 修：Claude Code 会话也按轮记录实际使用的模型/推理强度（turn 项写 model/modelId/effort 快照，turn 开始时记下），切换下一轮模型后历史 Claude 回复的模型标注不再跟着变。

## 0.22.3-lite.136 — 2026-12-15

- 修：Codex 会话也按轮记录实际使用的模型/推理强度（turn 项新增 model/modelId/effort 快照）——切换下一轮模型后，之前 Codex 回复的模型标注不再跟着变。Claude Code / Pi 下一步补齐。

## 0.22.3-lite.135 — 2026-12-15

- 修：带旧 Curia 服务商记录的 DSH 会话不再被 withChat 标成「服务商不支持（agent-unsupported）」路由，也不再算作「待切换服务商」——避免界面显示错误的服务商徽标/状态。

## 0.22.3-lite.134 — 2026-12-15

- 修：在最新 stage 的下一轮还在运行时，顶部 stage 分隔行不再停留在上一轮结束时的模型快照，改为显示这一轮当前的模型（与正在跑的回复头一致）；跑完后再用本轮快照。

## 0.22.3-lite.133 — 2026-12-15

- 修：从旧的 DSH-on-provider 会话复用配置新建时不再丢掉原来的权限模式（之前存的 mode 用了旧 providerId 作 key，而 DSH 草稿已把 providerId 规范成 null，导致回落成「请求批准」）。

## 0.22.3-lite.132 — 2026-12-15

- 修：停止状态的旧 DSH 会话（保存过 Curia 服务商的模型列表）现在直接选 DSH 本机模型/推理强度不会再被核心拒绝（`chat-option-invalid`）——校验前忽略旧的 `["antumi-…` 模型列表、旧模型 id，改用 DSH 本机模型目录。

## 0.22.3-lite.131 — 2026-12-15

- 修：按轮模型快照的查找键改为 `stageId/turnRef`。ACP 的 turn 编号在每个驱动/每个 stage 都从 1 重新开始，同一个 `dsh:1` 会出现在多条 stage 里；之前按 ref 存 byTurn 会让后一个 stage 的快照覆盖前一个，导致前一 stage 的回复头也显示后一 stage 选的模型。

## 0.22.3-lite.130 — 2026-12-15

- 修：内嵌终端隐藏后再显示，xterm 自动回复给 shell 的设备属性应答（`ESC[?1;2c`）不再被当作键盘输入写进 PowerShell 提示符——之前会让提示符后面出现 `[?1;2c`，此时输入的命令会被污染报 ParserError。现在 onData 里过滤掉 DA1/DA2 应答。

## 0.22.3-lite.129 — 2026-12-15

- 修：旧 DSH 会话里保存的 Curia 服务商模型值（`["antumi-…","…"]`）在发消息时不再弹黄色「DeepSeek Harness 未采用保存的 model: …」警告——DSH 驱动直接静默忽略这种旧值，按 DSH 本机默认模型启动（回复正常）。

## 0.22.3-lite.128 — 2026-12-15

- 修：会话顶部那条 stage 分隔行（「模型 · 12月15日 19:47」）在切换下一轮模型后也不再显示错/旧的模型，改用该 stage 已记录的轮次模型快照；没有记录时才回退原逻辑。

## 0.22.3-lite.127 — 2026-12-15

- 修：切换下一轮模型后，上一条回复的模型/推理强度标注不再被一起改掉。协议 turn 项新增这一轮实际使用的 model/modelId/effort，ACP 驱动在每轮开始时快照、结束时写入；消息头优先用该轮快照，老记录才回退 stage 状态。

## 0.22.3-lite.126 — 2026-12-15

- 修：切换下一轮模型后，上一条已回复消息的模型/推理强度标注不再被改成新选的模型——每条回复显示它所在 stage 实际运行时的模型（没有记录时才用当前会话的）。

## 0.22.3-lite.125 — 2026-12-15

- 修复旧 DSH 会话的模型菜单仍只显示 Qwen 三款的问题：这些会话旧状态里残留着当时服务商的模型列表，导致没有去取 DSH 自己的完整模型目录；现在 DSH 会话总会取本机目录并显示全部原生模型。

## 0.22.3-lite.124 — 2026-12-15

- DeepSeek Harness 会话不再走 Curia 自定义服务商：一律用你 DSH 自己的配置。模型菜单现在直接列出 DSH 的全部模型（DeepSeek-V4.1-Flash / V4-Pro · DeepSeek API、DeepSeek-V4.1-Flash / V4-Pro · DeepSeek Account、Kimi K3.1 Pro、Qwen3.8 Flash/Max、Qwen4 Max …），选哪个就切哪个，不用先切服务商。旧 DSH 会话里记录的 Curia 服务商/模型值会被忽略并回到本机默认。

## 0.22.3-lite.123 — 2026-12-15

- 统一所有聊天输入框底部：只保留 ＋、智能体、权限、模型、发送。输入框里不再有服务商下拉、账号下拉（账号仍在智能体菜单里）、上下文百分比、模型旁的推理强度后缀（推理强度仍在模型菜单里选）；切换智能体的待发送状态也不再显示服务商下拉。新建会话草稿、主会话、讨论/帮手等共用同一套精简布局，不论 Codex、DeepSeek Harness 还是其他模型。

## 0.22.3-lite.122 — 2026-12-15

- 去掉点击后输入框外圈变黑的框：`.chat-input-card` 聚焦时不再改边框颜色；智能体/模型/权限等下拉开菜单的按钮获得焦点时也不再画浏览器默认的黑色 outline（仍保留原有的浅色底高亮）。

## 0.22.3-lite.121 — 2026-12-15

- 账号选择并入智能体选择：点开输入框左下角的智能体（如 Codex）后，菜单在 Codex / DeepSeek Harness 下面直接接着「账号」区（跟随当前账号、各已登录账号、管理账号…）；主输入框不再单独放一个账号下拉。紧凑输入框（帮手等）保留原来的独立账号选择。账号数据未动。

## 0.22.3-lite.120 — 2026-12-15

- 推理强度里 DSH 的 `Provider default`（空值）原来显示为空白 chip，现在显示「默认」；`off` 原来直接显示英文，现在显示「关闭」。Qwen 的 `xhigh` 显示「很高」，DeepSeek 的 `max` 显示「最高」。

## 0.22.3-lite.119 — 2026-12-15

- 修复模型下拉里已选中的「最高」推理强度被鼠标悬停时变白字的对比度问题：悬停不再覆盖已选中 chip 的强调色底（之前 :hover 的特异度高于 [aria-checked='true']）。

## 0.22.3-lite.118 — 2026-12-15

- 模型下拉里重名的模型按 DSH 的分组名区分：本机配置下是 `DeepSeek-V4.1-Flash · DeepSeek API`、`DeepSeek-V4.1-Flash · DeepSeek Account` 等；Kimi、Qwen 等不重名的保持原名。

## 0.22.3-lite.117 — 2026-12-15

- ACP 类智能体（含 DeepSeek Harness）开会话被拒时，启动失败显示对方自己返回的原因（如历史会话被 DSH 占用的 `session "…" is already owned by an active write handle`），不再只贴 stderr 的启动杂讯/模型列表。

## 0.22.3-lite.116 — 2026-12-15

- 用 Curia 自己的服务商跑 DSH 时，不再整段丢掉你 DSH desktop 配置里的服务商：把 desktop patch 的 llm-pi-ai providers（Kimi、Qwen 等）与 Curia 的合并后再交给 DSH，同 id 时 Curia 的优先。

## 0.22.3-lite.115 — 2026-12-15

- 继承持久终端工具时，聊天进程里禁用只属于 DSH 窗口的终端面板行（无 terminalController 会一直 pending 并让每次启动打印 warning）；terminal_open / terminal_send 等工具不受影响。

## 0.22.3-lite.114 — 2026-12-15

- DeepSeek Harness 聊天继承你 DSH desktop profile 里启用的功能 bundle：自动审查（auto-review）、会话搜索、持久终端、工作树工具、Ralph、badge 技能——你在 desktop 移除哪个，Curia 的 DSH 聊天也同步移除。窗口类插件（网页界面、桌面宿主、通知、输入联想、主题等）不加载进聊天进程。

## 0.22.3-lite.113 — 2026-12-15

- 会话列表去掉时间下面的上下文占用电量条和百分比（输入框旁自己的占用显示仍在）。
- 服务器（WSL / SSH）项目的文件夹图标重画：灰色文件夹右下角是清晰的蓝色描边小地球，文件夹线条在地球周围留出空隙，不再用实心蓝点徽标。

## 0.22.3-lite.112 — 2026-12-15

- DeepSeek Harness 对话优先使用 DSH 桌面端（0.3 及以上）自带的 CLI——也就是你升级后的同一个 Harness 运行时；没有或版本不够时仍用 PATH 上的独立 dsh，旧桌面启动器继续提示安装 dsh 命令。
- DSH 对话会应用你本机 DSH desktop profile 的配置：默认模型、自定义服务商（Kimi、Qwen 等）、联网工具等；Curia 自己的权限预设与技能目录仍然生效（权限模式、技能目录由 Curia 的覆盖层重新声明）。

## 0.22.3-lite.111 — 2026-12-15

- 任务详情标题清空后离开输入框会恢复原标题，不再留下无法保存的空白框。
- 推送对话框：读取待推送提交失败时显示原因并停用推送；改推新分支时不再沿用“强制推送”；补上读屏可读的标题名称，最小窗口高度下可滚动。
- Git 面板打开 WSL 文件夹时不再显示 “internal error”，改为说明暂不支持并给出替代做法。
- 代理设置输入框恢复聚焦边框，不可用的 CLI 行显示为弱化；推理强度 chip 用键盘聚焦时有可见焦点环。
- 检查器切换标签时把当前标签滚入视野；浏览器历史页头在窄面板下换行。
- 项目配置/信任对话框把 setup/check 显示为“准备命令/验收命令”；中文界面不再出现裸的 “Agent”。
- 项目建议、创建 PR、继续委派失败时，对话框内直接显示错误并可重试，不再静默失败或只留被遮挡的全局提示。

## 0.22.3-lite.110 — 2026-12-15

- 位于 WSL 或服务器上的项目，在侧栏项目标题里把文件夹换成带小地球的标记，标题右侧显示所在位置（如“WSL Ubuntu”）和后端连接状态圆点；本机项目保持原样。

## 0.22.3-lite.109 — 2026-12-15

- 输入框的聚焦、工作和等待状态重新生效；默认配色下发送键禁用时变淡，停止键恢复次要样式。
- 搜索面板用左右方向键切换分类，Tab 可到达“包含已归档”、重试和底部标签。
- 会话列表显示上下文占用电量条和百分比；改名行的元信息回到标题下方。
- Git 分支操作对话框的标题、工具栏按钮和推送对话框按钮补上中文。
- 文件与终端页签溢出时把当前页签滚入视野，终端页签条不再显示横向滚动条；文件、端口空态居中。
- 智能体配置页的输入框与选择器同高；外观页色值控件与同页控件同高；浏览器诊断改用等宽字体。
- 侧栏置顶智能体不再预留滚动条；分屏两列各保留至少 400px。

## 0.22.3-lite.108 — 2026-12-15

- 文件筛选、常去页面、收藏、分支、任务依赖和终端命令等搜索框补上提示文字。
- 项目选择菜单底部的文件夹入口与列表项对齐；会话项目菜单的文件夹入口带上文件夹图标。

## 0.22.3-lite.107 — 2026-12-15

- 项目选择菜单里最近项目和已选项目上下滚动，Windows 文件夹与 WSL 文件夹固定在底部。
- 项目图标统一为灰色；侧栏引导线收在图标下方，不再压住图标。
- 左侧导航栏不再预留滚动条，选中项的底色与设置按钮一致。

## 0.22.3-lite.106 — 2026-12-15

- 选中回答时可添加到对话或在侧边聊天中提问。待发送的选段可展开查看、编辑和删除。
- 讨论列表里的模型标识沿用品牌色或当前主题的正文色。

## 0.22.3-lite.105 — 2026-12-15

- 桌面界面为纵向滚动条预留位置，内容溢出时保持原有宽度。

## 0.22.3-lite.104 — 2026-12-15

- 恢复紧凑成员栏，委派记录按成员栏的行高排列。

## 0.22.3-lite.103 — 2026-12-15

- 统一讨论成员与委派记录的行距、头像尺寸和内容对齐。

## 0.22.3-lite.102 — 2026-12-15

- 收起侧栏时采用紧凑图标行。讨论成员栏沿用单聊右栏的框架。

## 0.22.3-lite.101 — 2026-12-15

- 修复新建会话首页无法切换到讨论的问题。切换时保留当前输入和项目。

## 0.22.3-lite.100 — 2026-12-15

- 对齐会话侧栏的搜索和新建按钮，收起时仅保留列表开关。

## 0.22.3-lite.99 — 2026-12-15

- 内容区靠侧栏的上、下角采用与外侧相同的圆角。

## 0.22.3-lite.98 — 2026-12-15

- 移除会话侧栏细边框，四角使用同一圆角。

## 0.22.3-lite.97 — 2026-12-15

- 删除侧栏常驻的历史读取升级提醒。

## 0.22.3-lite.96 — 2026-12-15

- 精简设置页，移除等宽字体选择、重复的主题复制入口和通知测试。

## 0.22.3-lite.95 — 2026-12-15

- 会话行和讨论成员保留模型品牌色。

## 0.22.3-lite.94 — 2026-12-15

- 删除并行提问、盲选和单独重试。普通讨论权限与单聊多成员并发委派独立运行。
- 会话侧栏统一文件夹和讨论图标颜色，对齐标题、时间和讨论状态。默认主题统一为中性色。
- 外观设置支持下拉选择本机界面字体和等宽字体。

## 0.22.3-lite.93 — 2026-12-15

- 以 1cb521c6 为基础，恢复并行提问、盲选、单独重试和同会话多成员并发。保留账号索引修复、历史逐次审批、独立讨论权限以及新版搜索和会话界面。

## 0.22.3-lite.81.repair.2 — 2026-12-12

### 改进

- 导出会话时可以逐项选择附件和交付文件。“导出文件与附件”仅保留所选文件和清单，清单说明哪些文件无法打包。局部导出跳过关联会话。
- 快捷搜索标明已归档的会话，可过滤这些结果。Markdown 文件链接可以跳到指定章节。
- 长文本标签重载失效时可选中后重新粘贴。未发送的长文本正文只在内存中保留。

### 修复

- 上传长文本、编辑历史消息和连续创建任务时保护输入。跨会话复制的引用指向原文件，创建任务时图片最多添加 20 张。
- 群聊追问和重试保留独立评审或调研的范围。缺稿先补稿，空分工重新拆题，含冒号的成员名按完整姓名识别。
- 群聊区分同名成员与全员指令，点名后立刻输入不会改写收件人。Windows 深层目录也能生成附件副本。
- 微信切换会话后提示同批未执行的消息，长回复分段遭拒后停止发送剩余内容。
- Android 和鸿蒙在新会话启动失败时保留首条文字。鸿蒙按顺序上传照片，支持重试或跳过失败项，恢复消息时检查图片数量。
- CSV 和 TSV 预览显示当前草稿并可直接保存。PDF 刷新能从加载错误恢复，手动翻页回到页首。表格翻页和筛选同步更新可见内容与选中项。
- 快捷搜索的键盘选中项保持可见。用量记录只有单次数据时，数值相同的不同轮次分别统计。

- 查看计划和回答问答卡片时，回车与提交按钮按当前选择操作。
- 历史消息取消编辑后清理过期的粘贴提示。修正“其他，自己填写”的数字快捷键。
- 侧栏区分同名项目。任务分类按任务显示最近记录，设置搜索支持完整设置项名称。
- 匿名调研正确分工。恢复讨论时重试失败的步骤，评审和圆桌讨论按完整结论判断进度。
- 群聊点名会识别姓名边界。UTF-16 文本附件可按识别结果预览。
- 中文 Windows 路径可以启动受影响的智能体。账号设置显示未能共享的配置文件。
- 相邻对话的用量分别统计，代码改动中的注释行正确计入变更摘要。
- 微信长回复按顺序重试分段，通知使用 Curia 名称。
- 手机显示完整的项目外路径。鸿蒙项目命令按目录范围匹配。
- 表格预览正确显示公式结果和隐藏行列，按日期排序，刷新后恢复有效页。
- PDF 搜索定位当前命中。聊天和 Markdown 预览按文件名、行号与章节解析链接。

## 0.22.3-lite.81 — 2026-12-11

### 新功能

- 设置新增远程接入：SSH Linux 后端、手机加密配对、设备管理及个人微信授权会话接入。
- 恢复 Android 与鸿蒙客户端源码及配对流程。

### 改进

- 设置将智能体、服务商、账号归为模型与智能体，代理归为网络。
- 微信会话绑定与授权使用统一搜索选择器，手机连接方式和设备权限切换支持滑动选中动效。
- 精简远程接入设置的重复说明，保留地址、权限及配对等必要信息。
- 群聊的调研和评审阶段标签只显示阶段名称。

## 0.22.3-lite.80 — 2026-12-11

### 修复

- 修复可选开发服务运行器在应用启动时的默认构造参数初始化错误。全新配置没有 DSH Desktop 开发服务插件时正常启动，插件功能保持可选。
- 延续 .79 的 Curia Windows x64 完整功能、独立安装包与源码发布机制。

## 0.22.3-lite.79 — 2026-12-11

首次独立发行候选版本。因新用户实机验收发现启动异常，本安装包已撤回；请使用 .80 或更新版本。基于 Antumi v0.22.3。

### 新功能

- 外观支持半透明侧边栏，Windows 11 使用原生 Mica 背景材质，关闭后恢复原有外观。
- 团队支持 100 个专属 Fluent Color 团队图标选择（10 种多人协作图形、10 种配色），新建和编辑时可自选，团队使用处保持同一图标。
- 智能体提供 100 枚精选 3D 自选图标，支持自动分配、配置保存和全应用同步显示。
- 群聊支持图片和文件附件，成员人数不再受限，超出并发名额的成员自动排队等候。
- 群聊成员组合可按名称保存和复用，保留成员顺序、模型、服务商、分工和主持人。
- 回复末尾汇总本轮明确交付的文件，保留原改动摘要和文件打开操作。
- 群聊结论转为任务时自动沿用原团队，直接进入执行确认并保留权限校验。
- 聊天输入框的加号菜单可手动委派子任务。
- 恢复并持久化 Windows/WSL 项目选择、输入预测、开发服务和会话通知适配。

### 改进

- 完成独立 GitHub 发布配置、隐私审计、Windows 安装包与新用户入门文档；本地会话、凭据及用户文件不随包分发。
- 聊天标题栏统一状态槽、标题与操作对齐及按钮反馈；任务列表与看板共用顶部工具栏的位置和间距。
- 状态栏与额度详情卡的进度、周期名称和比例共用主题强调色，真实警告保持语义提示。
- 聊天引用选择器切换分类时保持统一高度，少量或无结果时不收缩。
- 单聊、群聊和任务会话标题共用字号、字重与行高；群聊标题去除重复的格式与进度标签，状态图标保留悬停说明。
- 精简普通会话、群聊及任务聊天的重复文案和无信息状态，统一会话标题、分支来源、回复脚注、执行卡片与二级菜单，保留安全审批和必要操作入口。
- Windows 原生 Mica 在主窗口初始化时建立，半透明开关仅改变渲染层，避免最大化窗口切换时闪屏。
- 半透明侧边栏保留工作区圆角边界与统一窗口底色，切换时减少原生整窗重绘。
- 所有主题共享统一的图标、字体、圆角和控件几何；切换主题仅改变颜色。
- 会话侧栏统一主文字字号、行高、缩进及分组间距。
- 悬停颜色与柔光改为平滑单向过渡，智能体管理移除多余关闭按钮。
- 主题以直接颜色名称显示，状态栏额度进度条和各智能体品牌图标更清晰。
- 普通操作按钮增加主题色悬停填充与柔光，列表／看板等分段选择用滑动选中块。
- 统一智能体、任务、会话及相关窗口的操作按钮样式，新建任务的两个创建按钮等高等宽。
- 智能体与团队的新建、模板、编辑和详情统一为设置式结构，任务的新建、执行配置、详情和会话也采用统一的标题与表单。
- 普通会话、群聊与成员配置采用清晰的选择行和表单；项目名称和路径分行显示，嵌套菜单支持逐层 Esc 返回。

- 智能体、团队和任务管理采用统一的分类导航与列表工作区；任务仍可切换为看板。
- 工具面板、检查器、群聊成员栏、预览缩放和内容折叠采用连贯过渡，拖动调整大小保持即时。
- 主导航、设置和常用工具按钮的悬停、选中与键盘焦点反馈保持一致。

- 会话列表滑动收起和展开时，图标、行距与项目连接线始终保持原位；连接线与图标对齐。

- 会话列表收起后保留窄图标栏，可继续切换项目与会话，顶部按钮恢复完整列表。

- 设置新增引导分组，历史会话提供搜索，键盘快捷键支持修改及恢复默认。

- 将会话列表折叠入口移至列表边缘，左下角仅保留设置；历史会话和键盘快捷键可在设置中直接打开。

- 设置统一正文与控件字号，精简通知、外观、服务商和代理的重复文字及选择控件；侧栏图标统一点击区域与间距。

- 统一智能体、团队、任务、会话检查器、项目配置与工具区的二级页面及菜单，窄窗编辑操作保持可达。

- 精简服务商、智能体、账号与代理的内部配置页面，套餐改为选择器，常用外观和并发设置直接显示。

- 统一设置页的字号、控件、通知说明和导航；支持搜索设置并保留上次打开的位置。

- 设置默认打开模型服务商，仅保留服务商、本机智能体、账号、代理和运行权限五项。
- 外观页支持预览颜色模式、调整主题颜色及字体、导入和导出配色；页面切换、模型菜单和新消息加入短过渡，可在「外观 → 高级」调整界面动效。
- 精简会话、智能体和设置页中的重复提示，统一侧边栏导航、项目文件夹和会话图标尺寸。
- 群聊成员移至右侧列表，提及与移除合并为成员操作；任务与群聊成员会话顶部栏仅保留必要状态和操作。
- 单人会话顶部仅保留必要状态及操作，Git 分支改为图标入口，无 Git 项目不占位置。
- 统一会话及任务的项目选择器与输入栏，普通会话可从选中内容新建任务。
- Windows 精简版集中提供会话、智能体、任务和设置，使用独立数据目录，按本机 Codex 的文字、字号和配色显示。

### 修复

- 内置浏览器不再遮挡搜索和快捷键说明，缩放窗口时用量卡片和弹出菜单保持在窗口内。

- 连续保存设置不再覆盖其他改动，从会话或编辑表单进入设置后可以继续原来的操作。

- 导出会话归档前会提示归档含聊天原文、可能含敏感信息。
- 预览帧只能读取已展示文件所在的目录，不再能读取任意本地文件。
- 关闭界面动效或窗口失焦时，循环动效与委派扇出光点同步停止。
- 鼠标点击不再出现键盘焦点环，设置焦点环颜色与全局一致。
- 提交、配色名和字体选项改用中文界面文案；普通会话准备中不再显示来源排查措辞。
- 通知、弹窗和 macOS 菜单统一使用产品名 Curia Lite。
- 确认卡单选行改为单个 Tab 停、空格选中；文档预览页签可用方向键切换，刷新保留页码和工作表。
- 修复单人会话附件上传期间切换页面后的归属与断线重连后的图片加载。
- 修复任务重做时的服务商路由，以及取消与验收等操作并发冲突。
- 修复快速输入后补全停滞、后台重复启动及群聊草稿切换丢失。
- 修复图片预览错图、Git 的 WSL 目录入口及目录验证期间无法取消。
- 修复窄窗输入框越界、权限颜色覆盖和 WSL 浏览器字号不一致。
- 修复群聊总结期间追加消息漏投、图片读取失败导致上传卡住，以及远程文件尚未上传完成时提前发送。
- 修复群聊进度、窄窗标题和成员栏、委派面板、模型编辑表与任务弹窗的溢出和错位。
- 修复聊天和委派历史自动跳转、权限模式回退；计划模式允许按需只读协作并自动显示新增委派。
- 修复异常启动目录清理、会话切换滚动状态。
- 修复团队编辑双滚动条，统一开发服务主题和表单布局。
- 移除输入框重复的 Tab 采用提示。## 0.22.3 — 2026-12-02

### 新功能

- 发过的消息可以「编辑」后重新发出，从那里接着聊；Claude Code、ZCode 和 OpenCode 还能一并撤回文件改动。
- OpenCode 2.3 及以上、CodeBuddy、CodeArts 和 DeepSeek Harness 工作时也能「立刻插入」补充说明；不能插话的 Agent 可「打断并发送」。
- Antigravity 使用 agy 原生 ACP 时，工作中可「立刻插入」文字和图片（感谢 @EchoanH 贡献）。
- 事项自动化先建任务只读分析，确认后在同一任务和会话里执行；Agent 缺信息时可在事项上提问并 @报告人，回复后自动接着做。
- 事项自动化交付的任务被打回、PR 被要求修改或检查失败时自动返工，别人完成后自动验收；收件箱新增「自动处理」视图。
- 事项自动化工作中发现事项被关闭或改派，会停下并写明原因，点「继续」接着做。
- 接手事项分析后，Agent 可根据讨论生成关联任务草稿，在会话里查看、编辑并确认创建。
- 支持 TRAE CLI 2.0，可添加多个国内版或国际版账号、额度用完自动换号，Windows 上也能一键安装（感谢 @lyx14 贡献）。
- 支持 omp（oh-my-pi）：可在聊天、任务和定时里使用，有默认、自动、规划、只读和全部放行五种模式。
- Windows 和 Linux 有了系统托盘图标，关闭主窗口时可选最小化到托盘或直接退出（感谢 @EchoanH 贡献）。
- 会话本轮失败或团队成员工作失败时，桌面和 Android App 会提醒，并说明是模型服务不可用还是 API 凭据失效（感谢 @ifwlzs 贡献）。
- 「可用更新」支持忽略某个 Agent 版本，有新版时会再提醒。
- 设置 → 会话里可改「worktree 存放位置」，之后新建的 worktree 放到选的文件夹。
- 鸿蒙版：图标显示等你处理的会话数，可「立刻插入」，输入框支持 @ 和 /，会话里能看待办和后台任务（感谢 @lyx14 贡献）。
- Android：会话列表长按或左滑可归档、删除会话；任务交付待验收时会收到提醒（感谢 @ifwlzs 贡献）。

### 改进

- 消息旁可「编辑后发送」，把原消息连同图片和引文放回输入框改好再发（感谢 @ifwlzs 贡献）。
- 任务会话也能「重新连接并重试」失败的回合，结果不明时可「同步发送状态」（感谢 @ifwlzs 贡献）。
- 收件箱和事项自动化里的「排查」「修复」改叫「分析」「执行」；手动「会话分析」对需求看可行性，对 PR 做评审。
- 事项自动化按中枢 Agent 配置的权限分析事项，可选全部放行等模式。
- 团队任务运行中也能切换开发权限，启动时默认选中这个团队上次用的权限。
- 自定义服务商支持 HTTP 地址，可连接公司内网等其他机器上的 CLIProxyAPI 服务。
- Agent 预览按会话目录授权，目录外的文件可逐个授权预览。
- 右侧文件面板打开 Markdown 文件时默认显示预览。
- 设置 → 账号 登录进行中时可打开或复制登录链接，终端里的网址也能直接点击（感谢 @lyx14 贡献）。
- 鸿蒙版推送提醒显示 Agent 最后的回复或提出的问题（感谢 @lyx14 贡献）。
- 任务详情的回写记录分列对齐，「评论更新」里的评论直接显示成文字。
- 会话列表不再能被整体折叠，勾选框改用当前配色的主色，「支持与反馈」改用喇叭图标。

### 修复

- Agent 启动失败或停止超时后，原进程退出前不会再有第二个 Agent 写同一会话（感谢 @ifwlzs 贡献）。
- Codex 没接住的插话退回队列后，原文、图片和引用不再丢失（感谢 @ifwlzs 贡献）。
- 「沿用配置开新会话」和新建分支不再丢掉自定义智能体的身份、只读限制和账号（感谢 @EchoanH 贡献）。
- 交给团队后不再卡在启动弹窗或误报状态错误（感谢 @EchoanH 贡献）。
- Git 面板「继续变基」不再受本机默认 Git 编辑器配置影响（感谢 @EchoanH 贡献）。
- Claude Code 和 Codex 的新会话首次输入 `/` 不再缺少命令和技能（感谢 @123ewk 贡献）。
- ZCode 的模型菜单可以切到 ZCode 里配置的其他模型（感谢 @qinsx2002 贡献）。
- CodeArts 和 Codex 里以文件或引文开头的消息不再被当成斜杠命令（感谢 @ifwlzs 贡献）。
- 添加账号时登录没完成或登成已有账号，不再留下空账号或重复账号（感谢 @lyx14 贡献）。
- 手机给已停止的任务会话发消息时会先恢复任务再发出，权限切换后自动重连；Android 的「本轮结束」提醒不再漏掉（感谢 @ifwlzs 贡献）。
- Android 上 Codex 运行中提出的问题能在输入框上方看全并直接答复。
- 鸿蒙版打开很长的会话不再卡住，换的模型和权限不再显示成旧选项，删掉的行数不再显示成绿色（感谢 @lyx14 贡献）。
- 委派进行中给主会话发消息不再立即报 Agent 进程已退出。
- OpenCode 首条消息发 /compact 能正常压缩，它发起的委派不再挂到别的会话上。
- 「可用更新」能识别 OpenCode 带 v 的版本号，以及用官方脚本安装的 Pi。
- 新会话切换分支被其他会话挡住时，会提示是哪个会话、何时可以重试。
- 聊天平台用 Codex 回答时能读取项目，开启「允许创建任务」后也能建任务。
- 浏览器里元素被弹窗挡住时不再误报找不到元素，面板被遮住时截图和点击不再超时。
- Windows 上会话标题总结、分支命名、翻译等不再因临时文件夹被占用而失败。
- 会话工作时，右键菜单不再自动关闭。
- 事项分析不再提示不存在的按钮，提交验收时事项被改派也不再跳过总结评论。

## 0.22.3-beta.2 — 2026-12-01

### 新功能

- 事项自动化先建任务并只读排查。出结论后，可点「开始修复」或在原会话说明要改哪些项目，在同一任务和会话里继续。
- Antigravity 使用 agy 原生 ACP 时，工作中可「立刻插入」文字和图片补充说明（感谢 @EchoanH 贡献）。
- 设置 → 会话里可改「worktree 存放位置」，之后新建的 worktree 放到选的文件夹，已有的留在原处照常管理和清理。
- 支持 omp（oh-my-pi）：可在聊天、任务和定时里使用，有默认、自动、规划、只读和全部放行五种模式。

### 改进

- 事项从自动排查转为修复任务时沿用原会话，删除任务后可在「已归档」查看完整聊天。
- 桌面聊天的消息旁可「编辑后发送」，把原消息连同图片和引文放回输入框改好再发（感谢 @ifwlzs 贡献）。
- 任务会话也能「重新连接并重试」失败的回合，结果不明时可「同步发送状态」，不会重复发出（感谢 @ifwlzs 贡献）。
- 桌面端的 Agent 预览共用会话目录规则，产物有独立存放位置，目录外的文件可逐个授权预览。
- OpenCode 会话里编辑已发的消息，会在原会话里撤回重发，可选撤回文件改动，不再新建分支会话。
- 团队任务运行中也能在团队面板里切换开发权限，启动时默认选中这个团队上次用的权限。
- 编辑消息改为 fork 新会话时，确认框会说明新会话是否要先读聊天记录、确认后是否立即开始。
- 桌面端「支持与反馈」改用喇叭图标，和「会话」更容易区分。

### 修复

- Android：Codex 运行中提出的问题现在能在输入框上方看全并选择答复。
- 任务检查器的「团队」页不再比其他页多缩进一截，边距和其他页一致。
- 新会话因其他会话占用工作目录而无法切换分支时，首条消息会提示哪个会话挡住了切换，以及何时可以重试。
- 新建分支不再丢掉自定义智能体的名称、角色指令和只读限制。
- Android 手机给已停止的任务会话发消息时，会先恢复任务再发出（感谢 @ifwlzs 贡献）。
- 鸿蒙版手机给已停止的任务会话发消息时，同样会先恢复任务再发出。
- CodeArts 和 Codex 聊天里以文件或引文开头的消息不再被当成斜杠命令执行（感谢 @ifwlzs 贡献）。
- OpenCode 会话第一条消息发 /compact 不再被当作普通消息，压缩时显示进度提示。
- ZCode 对话的模型菜单不再只有当前模型，可以切到 ZCode 里配置的其他模型（感谢 @qinsx2002 贡献）。
- Claude Code 和 Codex 的新会话首次输入 `/` 不再缺少命令和技能，不必先发一条消息（感谢 @123ewk 贡献）。
- 聊天平台接入用 Codex 回答时，新模型能读取项目，开启「允许创建任务」后也能建任务。
- OpenCode 会话发起的委派不再挂到别的会话上；后台服务接手续跑时，Curia 工具会明确报错。
- 浏览器里元素被弹窗挡住时，Agent 不再误报找不到元素；面板被菜单或对话框盖住时，截图和点击也不再超时。

## 0.22.3-beta.1 — 2026-11-30

### 新功能

- 接手事项排查后，Agent 可根据讨论生成关联任务草稿，你可以在会话里查看、编辑并确认创建。
- Android 手机端会话列表支持长按或左滑打开菜单，归档或删除会话。
- 支持 TRAE CLI 2.0：可在聊天、任务和预约里使用，带命令审批、提问、计划审批和会话恢复；需先在终端运行 traecli login 登录（感谢 @lyx14 贡献）。
- 鸿蒙版手机端的会话里可查看和勾选待办，也能看到 Agent 在后台跑的命令和子 Agent 并单独停止（感谢 @lyx14 贡献）。
- OpenCode 2.3 及以上、CodeBuddy、CodeArts 和 DeepSeek Harness 工作时也能「立刻插入」补充说明，不用等这一轮结束。
- 不能插话的 Agent 工作时，输入框可「打断并发送」：停下这一轮，马上把新消息作为下一轮发出。
- 发过的消息可以「编辑」后重新发出，从那里接着聊，Claude Code 和 ZCode 还能一并撤回文件改动；支持 Claude Code、Codex、CodeBuddy 和 ZCode（仅最后一条）。
- 任务交付待验收时，已配对的 Android App 会收到「任务已交付，等你验收」，点按打开任务（感谢 @ifwlzs 贡献）。
- 会话本轮失败或团队成员工作失败时，桌面和 Android App 会提醒，并说明是模型服务不可用还是 API 凭据失效（感谢 @ifwlzs 贡献）。

### 改进

- 自定义服务商支持 HTTP 地址，可连接公司内网等其他机器上的 CLIProxyAPI 服务。

### 修复

- 手机权限切换后自动重新连接，只读模式不再保留可操作的菜单。
- 鸿蒙版手机端里改动删掉的行数不再显示成绿色（感谢 @lyx14 贡献）。
- Windows 上会话标题总结、任务分支命名、翻译等不再因临时文件夹被占用而失败。
- 委派进行中给主会话发消息不再立即报 Agent 进程已退出。
- 会话工作时，侧边栏和其他地方的右键菜单不再自动关闭。
- Android 连着电脑时，普通任务会话的「本轮结束」提醒不再漏掉（感谢 @ifwlzs 贡献）。
- Android 的推送没在当前电脑登记成功时，会话提醒改由 App 自己发出，不再漏掉（感谢 @ifwlzs 贡献）。

## 0.22.2 — 2026-11-30

### 新功能

- 智能体有了自己的记忆：会话里能看到它「记住了」什么，在智能体的「记忆」里可查看、修改或清空，也能自动整理出条目等你确认。
- 智能体可接入企业微信，同事可以私聊或在群里 @ 机器人，发送文字和图片向它提问。
- 在「设置 → 手机」扫码绑定个人微信，可在机器人私聊里给选定对话发消息、跟进状态、回答选择题和确认部分 Codex 修改。
- 新增鸿蒙原生版手机端：可配对、聊天、回答确认、看任务，下载后用自己的华为开发者账号签名安装（感谢 @lyx14 贡献）。
- Android 手机 App 关着也能收到提醒：可在「设置」开启后台连接和本地通知（感谢 @ifwlzs 贡献），或装 ntfy 接收推送，点开直达会话。
- 主会话可以给每个委派的开发成员划定修改目录，目录不重叠的成员同时进行，先做完的结果先交回。
- Lark 接入也可按需开放文档工具，智能体可使用机器人身份读写已分享的文档。
- 无项目的普通会话可在输入框上方添加项目，保留聊天记录并在项目目录继续。

### 改进

- 委派成员工作时，可在它的会话里插话纠偏，Agent 不支持插话时可「打断并纠偏」，也可让主 Agent 转达一句。
- 委派的成员修改文件时，主会话可以继续对话。
- 「设置 → 手机」用标签页展示各连接方式，并可分别下载 Android 版和鸿蒙版。
- 智能体会话、委派、团队和聊天平台会话不再读写 Claude Code 和 Codex 自带的记忆，普通会话照旧。
- 发送消息后直接显示在聊天记录里，省去飞入动画。
- 事项自动化可在同一个弹窗配置中枢 Agent、服务商、模型和权限模式。
- 收件箱把分析状态和建任务结果放到事项标题下方，方便扫读。
- 服务商选项简写为「本机配置」，只有这一项时输入框不再显示下拉框。
- 「运行位置」移到「设置 → 工作区」首位。
- 工具栏空间充足时显示面板名称和数量，左侧「会话」图标显示有未读回复的会话数。
- 更新任务看板、会话、设置和帮助的图标，帮助菜单把联系作者收进「支持与反馈」。
- 微信远程可选择接收哪些提醒，并用 `/status` 查看当前动作和待确认请求。
- 状态栏「反馈 → 加入交流群」换成新的微信群二维码。

### 修复

- 有为事项开的会话时，Curia 不再长时间占满 CPU、让界面和额度刷新变慢。
- 委派结果回传失败时不再反复重启主会话，可在卡片上重试或标记已处理。
- Agent 回合中断或失败、委派结束时，不再误报主会话回合完成。
- 团队任务交付后会提示「待验收」，通知标题显示团队名称。
- 一组委派全部结束后，主会话的标记停止转动；子 Agent 等待时主会话会显示等待状态。
- 新会话在项目原目录切换分支时，首条消息不再发送失败。
- 飞书和 Lark 的「话题内免 @」保存后立即生效，单个接入启动失败不再断开其他平台。
- 聊天平台更换连接时不再卡在图片下载，未获确认的回复不会自动重发。
- 微信远程单条消息投递结果不明时，后续提醒仍可继续发送。
- Windows 上，聊天里以 `/D:/` 开头的文件链接可以正常打开。
- 渐变背景下收起侧栏时，会话列表和聊天面板顶部不再错位。
- 会话页头换行时，状态指示器不再跑到标题上方。
- 「委派记录」的内容边缘与检查器其他标签页对齐，来源插件设置的标题不再偏上。
- 校验超出数量上限的数据时会及早拒绝，减少内存占用。

### 致谢

- 感谢之前版本的贡献者：@javalover123（CodeArts）、@llleeeooo666（WSL 与 Ubuntu 20.04）、@guobingke（DeepSeek Harness、Antigravity 安装与 Windows 兼容）、@qinsx2002（终端复制与 Git 兼容）、@EchoanH（自定义背景、CLI 代理、Antigravity 与 Windows 修复）、@lyx14（守护进程自动重启、鸿蒙版）、@ifwlzs（Android 后台连接与通知）。

## 0.22.2-beta.5 — 2026-11-29

### 新功能

- 主会话可以给每个委派的开发成员划定修改目录，目录不重叠的成员同时进行，先做完的结果先交回。
- 手机 App 可在「设置」开启后台连接和会话通知，不装 ntfy 也能在锁屏时收到等你确认和本轮结束的提醒，点按打开会话（仅 Android）（感谢 @ifwlzs 贡献）。
- 新增鸿蒙原生版手机端：可配对、聊天、回答确认、看任务，从 GitHub Releases 下载后用自己的华为开发者账号签名安装；自己登记构建的还能经华为推送收到会话提醒（感谢 @lyx14 贡献）。

### 修复

- 「委派记录」的内容边缘与检查器其他标签页对齐，高亮记录里的文字不再贴边。
- 委派结果回传失败时不再反复重启主会话，连续失败后可在卡片上重试。
- 委派结果送达待确认时，可在卡片上标记已处理，让后续结果继续回传。
- Agent 回合中断或失败时不再误报完成，聊天计时跟随当前回合。
- 团队任务交付后会提示「待验收」，委派结束不再误报主会话回合完成，通知标题显示团队名称。
- Windows 上，聊天里以 `/D:/` 等格式开头的文件链接可以正常打开。

## 0.22.2-beta.4 — 2026-11-28

### 新功能

- 手机 App 可以自己接收推送：装 ntfy 后在 设置 → 通知 里打开，App 关着也能收到带会话标题的提醒，点开直达会话（仅 Android）。
- 在「设置 → 手机」可扫码绑定个人微信，从机器人私聊向选定对话发送消息并跟进运行状态。
- 个人微信可切换和恢复桌面授权的对话，回答单道选择题，并确认部分 Codex 文件修改。

### 改进

- 点开手机上的 ntfy 推送会直接进入对应会话（需更新手机 App）。
- 「设置 → 手机」用标签页展示各连接方式，扫码和网络配置更容易找到。
- 微信远程在设置、机器人帮助和审批提醒里显示使用说明及可直接复制的审批命令。
- 微信远程可选择接收哪些提醒，并通过 `/status` 查看当前动作和待确认请求。

### 修复

- 微信远程单条消息投递结果不明时，后续桌面轮次仍可继续发送提醒。

## 0.22.2-beta.3 — 2026-11-28

### 新功能

- 智能体可接入企业微信，同事可以私聊或在群里 @ 机器人，发送文字和图片向它提问。

### 改进

- 更新桌面端任务看板、会话、设置和帮助的图标。
- 委派的成员修改文件时，主会话可以继续对话；主 Agent 会被提醒这一轮先不改文件。
- 委派子会话和团队成员工作时，可以在它的会话里直接插话纠偏（需 Agent 支持）。
- 委派成员的 Agent 不支持插话时，可以在子会话里「打断并纠偏」：停下这一步，带着你的补充接着做。
- 在主会话里说一句「让成员别动某处」，主 Agent 可以直接转达给正在工作的成员，不必取消重派。

### 修复

- 飞书和 Lark 的「话题内免 @」开关保存后立即生效，单个接入启动失败不再断开其他平台。
- 聊天平台更换连接时不再卡在图片下载，未获确认的回复不会自动重发。

## 0.22.2-beta.2 — 2026-11-28

### 新功能

- Lark 接入也可按需开放文档工具，智能体可使用机器人身份读写已分享的文档。

### 改进

- 发送消息后直接显示在聊天记录里，省去飞入和飞线动画。
- 桌面端服务商选项简写为「本机配置」，它是唯一选项时，会话输入框省略下拉框。
- 收件箱把分析状态和建任务结果放到事项标题下方，方便扫读。
- 事项自动化可在同一个弹窗配置中枢 Agent、服务商、模型和权限模式。
- 状态栏「反馈 → 加入交流群」换成新的微信群二维码。

### 修复

- 校验超出数量上限的数据时会及早拒绝，减少不必要的内存占用。
- 新会话在项目原目录切换分支时，首条消息不再因误判 Agent 忙碌而发送失败。
- 一组委派全部结束后，主会话的球形标记和外圈停止转动与呼吸。
- 子 Agent 等待授权或回答时，主会话在列表和页头会显示等待状态。
- 来源插件的「连接与同步」标题和登录状态不再偏上。
- 有为事项开的会话时，智能体工作期间 Curia 不再长时间占满 CPU、让界面和额度刷新变慢。
- 会话页头换行时，状态指示器不再跑到标题上方。

## 0.22.1 — 2026-11-27

### 新功能

- 飞书和 Lark 的任务卡片支持开始与验收。提问人可通过或写原因退回，主人确认后继续返工。
- 聊天平台创建的任务可在原话题通知进度，涵盖开始、提交验收（含总结和 PR）、完成和取消。
- 事项自动化可选项目、智能体和模型，在独立工作区执行、检查并提交 GitHub PR，支持容量限制和人工接手。
- Antigravity 支持多个 Google 账号，可单独查看额度和在会话中切换。ACP 后端可选自动、agy 原生或独立服务器（感谢 @EchoanH 贡献）。
- 「设置 → 外观」可上传背景图或选用 6 款渐变，覆盖整个窗口或外框，并调节毛玻璃效果（感谢 @EchoanH 贡献）。
- 飞书接入可按需开放文档工具，智能体可使用机器人身份读写已分享的文档。
- 飞书和 Lark 可开启话题内免 @。机器人回答后，提问人可在仅有双方参与的话题里直接追问。
- 「设置 → 智能体 → 代理」可为本地 CLI 配置和测试代理，每个 CLI 可单独选择是否使用（感谢 @EchoanH 贡献）。
- 「设置 → 集成 → 回写」可按事项类型设规则和演练，任务详情可预览下一步回写。需更新来源插件。
- 移交会话或任务时，可为接手的智能体选择服务商或账号。

### 改进

- 任务、例程、团队和手机端可选服务商，各智能体可记住常用服务商，模型列表随选择更新。
- 空闲会话可切换服务商并继续聊天。服务商失效时会保留选择并提示。
- 新会话可直接进入聊天页等待准备，项目配置可跳过本次运行。
- 聊天中可调整排队消息的发送顺序。
- 智能体 5 分钟没有可见进展时会提示继续等待或停止。
- 送达情况不明时，可把原文、图片和引用恢复到输入框，或移除本地发送记录。
- 消息发送失败会显示紧凑状态，可展开错误详情。
- 聊天、委派详情和错误浮条移除了「找作者」和提 Issue 入口。
- 聊天平台接入设置按步骤展示，开关说明可点击旁边的 ⓘ 查看。
- 看板快捷建任务可选择团队，展开更多选项后保留选择。
- 新建会话可通过 @ 选择智能体、外部智能体和团队。
- 手机端发送后立即清空输入并显示状态，可连续排队、查看队列、取消或继续暂停的消息。
- 事项自动化的中枢可选权限模式和提示词。打开「允许新建任务」后，可处理未分配给你的事项。
- 事项自动化也可处理非 GitHub 仓库，检查后把提交留在任务分支上等待验收。
- 事项自动化排查可自动执行读文件、搜索等只读操作。
- 按规则回写只改分配给你的事项，重启后仍可继续，写入失败会自动重试。需更新来源插件。
- 「外部智能体」可验证 DeepSeek Harness 模型、检查 CLI 更新，并提供未验证版本的回退命令（感谢 @guobingke 贡献）。
- 「外部智能体」的接入指南提供中英文的分步说明。
- GitHub 新增问题与功能建议表单，方便说明版本、复现步骤和接入方式。

### 修复

- 智能体会话失效后不再一直显示运行中，重试未送达的消息也会保留队列。Codex 首次回应前可停止。
- Windows 上智能体回答时，输入框使用静态边框；窗口和任务栏图标也会完整显示（感谢 @EchoanH 贡献）。
- 新建会话和添加项目时，最近项目不再因工作区副本查询而迟迟不显示。
- 点侧栏项目旁的 ＋ 新建会话，不再默认选中工作区副本。
- Antigravity 担任队长或只读成员时不再因缺少只读模式报错。团队配置会提前提示不支持的智能体（感谢 @EchoanH 贡献）。
- 全窗口背景下，下拉菜单和子菜单不再偏移（感谢 @EchoanH 贡献），附加项目也可右键设为主要项目。
- 从 CC Switch 导入 Claude 的 1M 模型后，测试连接不再报模型名无效，会话也会保留 1M 选择（感谢 @EchoanH 贡献）。
- 在 WSL 中安装和登录 Antigravity 后，不再误报缺少 CLI 或登录校验失败（感谢 @guobingke 贡献）。
- Antigravity 等待浏览器授权时可停止会话，之后可重试首条消息（感谢 @guobingke 贡献）。
- macOS 或 Linux 没有 unzip 时，安装 Antigravity 可改用 Python 3（感谢 @guobingke 贡献）。
- 后台守护进程意外退出后，应用会在几分钟内重新启动它（感谢 @lyx14 贡献）。
- 导入本机会话后，可在继续对话前选择模型。
- 审批可继续用数字键选择、用 Enter 提交，切回允许后键盘操作也能恢复。
- 新建工作区副本会话时，不再被原项目正在工作的智能体阻挡。
- Claude 的上下文用量不再被缺少计数的消息清零。
- 自动排查和修复不再因审批或回答问题而误判为人工接管。
- 回合刚结束时点击停止不再误报异常，异常提示也可提前关闭。
- 旧回写重试不再倒退事项状态或重复发评论，事项交给别人后不再续发评论。
- 聊天平台的项目列表、搜索和读取可处理以两个点开头的文件名，访问仍限于已授权目录。
- Windows 上停止会话时，即使无法结束整个进程树，也会尝试结束主进程（感谢 @guobingke 贡献）。
- Windows 无法验证 Gemini CLI 启动脚本时，外部智能体列表仍可加载（感谢 @guobingke 贡献）。
- Windows 可正确识别工作区副本分支，清理时也能识别 Git 确认可移除的副本（感谢 @guobingke 贡献）。
- Windows 同时上传同一张图片时不再发生文件写入冲突（感谢 @guobingke 贡献）。
- 配置和新建会话时，Antigravity 的推理强度可正常选择（感谢 @EchoanH 贡献）。
- 终端选中文字时可用 Ctrl+C 或 Ctrl+Shift+C 复制。「引用到对话」也不会在划到左上角时消失（感谢 @qinsx2002 贡献）。
- Ubuntu 22.04 自带的 Git 可正常读取项目分支状态（感谢 @qinsx2002 贡献）。
- 排队的团队委派会在启动时使用主会话当前的权限选择。
- 从设置页返回时，宠物不再先闪成默认形象。
- 更新 DeepSeek Harness CLI 后可读取模型和服务商，更新 Curia 后也可正常启动（感谢 @guobingke 贡献）。
- 聊天平台消息附带多张图片时，智能体会收到所有图片。

## 0.22.1-beta.3 — 2026-11-26

### 新功能

- Antigravity 支持双 ACP 后端：可在 设置 → 外部智能体 中选择自动、agy 原生 ACP 或独立 ACP Server，并复用现有账号与额度。
- Antigravity 支持多账号：在设置 → 账号中添加 Google 账号、分别查看额度，并在会话中切换。
- 「设置 → 外观」新增自定义背景：可上传本地图片或选用 6 款渐变，铺满整个窗口或仅外框，并调节毛玻璃效果。
- 移交会话或任务时，选好接手的 Agent 后可在输入框下方选择它使用的服务商或自己的账号。

### 改进

- Agent 连续 5 分钟没有可见进展时会提示，可继续等待或停止，不会自动重发消息。
- 消息送达情况不明时，可保留原文、图片和引用恢复到输入框，或移除本地发送记录。
- 消息发送失败时显示紧凑状态，错误详情可展开查看。
- 聊天、委派详情和错误浮条不再展示「找作者」或提 Issue 入口。
- GitHub 反馈新增问题与功能建议表单，引导提供版本、复现步骤和接入方式；应用内报错反馈可预填环境与错误信息。
- 设置 → 外部智能体的「接入指南」改为打开分步的 Agent 接入文档，提供中英文版本。
- 事项自动化的排查不再弹出审批：读文件、搜索、只读命令（如 `gh issue view`）自动放行，其余自动拒绝。

### 修复

- Agent 会话失效后不再一直显示运行中，未送达消息可重试且保留排队消息；Codex 尚未回应时也能停止。
- 「添加项目」立即显示已有源项目，副本信息在后台加载，不再因 Git 查询迟迟不弹出。
- 导入本机历史会话后，不再因缺少模型列表而无法在继续对话前选择模型。
- 权限确认框出现后，数字键选择和 Enter 提交不再失效，从拒绝切回允许时也能继续用键盘操作。
- 新建 worktree 会话不再被原项目中正在工作的 Agent 阻挡，可独立开始任务。
- Claude 的上下文用量不再被未提供有效计数的消息误清零，回合结束后保留最近一次有效用量。
- 自动排查和修复不再因审批或回答问题被误判为人工接管。

## 0.22.1-beta.2 — 2026-11-26

### 新功能

- 来源中枢可自主选择项目、执行 Agent、模型并生成修复任务，在独立工作区完成修复和检查后创建 GitHub PR；支持容量限制和人工接手。
- 「设置 → 集成 → 回写」可按事项类型（缺陷、需求、PR 等）分别设规则，并可开演练模式只看会写什么；任务详情能预览下一步的回写。需更新来源插件。

### 改进

- 设置中的插件与外部智能体页面新增找作者、提 Issue 和开发指南入口，方便申请或自行接入。
- 来源设置中的「新问题自动排查」更名为「事项自动化」，下拉统一使用组件菜单，连接配置与高级设置按需展开，运行额度紧凑并排。
- 来源回写改为按事项类型独立配置，列表显示规则摘要；未配置的类型不自动回写，不再沿用通用规则。
- 按规则回写时只改分配给你的事项：事项交给别人（如测试）后不再动它；core 重启不再丢掉还没发出的回写，状态写入失败会自动重试。需更新来源插件。

### 修复

- 异常提示缩短为 3 秒，可手动关闭，悬停后继续剩余计时；回合刚结束时点击停止不再误报异常。
- 来源回写的旧阶段重试不再倒退事项状态；交给别人后不再续发评论，断连耗尽后仍可手动重试。

## 0.22.1-beta.1 — 2026-11-25

### 新功能

- 异常提示旁可「找作者」或创建 GitHub Issue，支持微信二维码、脱敏问题信息复制和 Issue 自动预填。

### 改进

- 项目选择默认展示源项目，工作区副本折叠显示分支，已添加的副本带有标记，减少同名目录误选。
- 「外部智能体」可以验证 DeepSeek Harness 的本机模型，不再把未验证显示成登录提示。
- 「外部智能体」可识别全局安装的 DeepSeek Harness 命令行并检查更新，不会升级桌面版。
- 「外部智能体」在 DeepSeek Harness 出了 Curia 还没验证过的新版时会写明，并给出退回的命令。

### 修复

- 聊天渠道的项目列表、搜索和读取不再误拦以两个点开头的文件名。
- Antigravity 在 WSL 中可通过 Windows 默认浏览器授权，安装后不再误报「未找到 CLI」。
- Antigravity 等待浏览器授权时可停止会话，取消后可重试首条消息。
- Linux 或 macOS 缺少 `unzip` 时可通过 Python 3 安装 Antigravity；两者都没有时会在下载前提示。
- Windows 无法结束整个智能体进程树时，「停止」仍会尝试结束该会话的主进程。
- Windows 上无法直接验证 Gemini CLI 启动脚本时，外部智能体列表仍能正常加载。
- Windows 上可正确识别工作树所在的分支，并清理经 Git 确认可安全移除的工作树。
- Windows 上同一张图片同时上传时，不再因为文件写入冲突而报错。
- 聊天渠道的项目列表和搜索只返回获准访问的项目目录内的内容。
- 配置智能体、新建会话等处选择 Antigravity 的其他模型时，不再无法选择推理强度。
- 终端选中文字后可用 Ctrl+C 或 Ctrl+Shift+C 复制，不再误中断命令。
- 终端划选到左上边缘后，“引用到对话”不再消失，并保持在终端内。
- 使用 Ubuntu 22.04 自带 Git 时，Git 面板打开项目和读取分支状态不再报 internal error。
- 会话委派的团队在排队后启动时，开发成员不再沿用旧权限，会跟随主会话当前选择，包括「全部放行」。
- 从设置页返回时，宠物不再先闪成默认形象。
- DeepSeek Harness 装了新版 CLI 后不再读不到模型，会话中也不再丢失 DSH 自己配置的服务商模型。
- 更新 Curia 后，DeepSeek Harness 不再因沿用旧的运行时插件而无法启动。
- 在聊天平台带多张图片提问时，Agent 不再漏看其中的图片。
- 回写不再把总结评论发两遍，重试过的评论也不再重复；已完成的事项不会被一个未知状态重新打开。

## 0.22.0 — 2026-11-25

### 破坏性改动

- 桌面端与后端需配套更新；现有智能体、团队和聊天记录保留。

### 新功能

- 设置 → 后端位置可选远程服务器：经 SSH 在一台 Linux 服务器上运行后端，任务、会话和 Agent 都在服务器上。
- 聊天输入框支持 @团队：在独立任务中开发，成果回传后由主智能体合并并验证。
- 同一智能体可同时接入聊天平台和在 Curia 中使用，渠道运行仍只使用受限的项目工具。
- 从来源导入的任务可以回写原事项：任务详情里改状态、发评论；也可在「设置 → 集成」设规则，开始、提交验收、验收通过时自动改状态，同时发 Agent 写的总结。需更新来源插件。
- 「设置 → 服务商」可从 CC Switch 导入 Claude Code / Codex API 服务商（含未启用项），支持预览勾选、跳过重复项，Key 不在预览中显示。
- 「设置 → 插件」的推荐列表加入飞书项目 / Meegle 和 TAPD：用令牌把空间里的工作项同步进收件箱。
- 输入框的 ＋ 可选「添加文件」：任意文件都能附上，图片仍作为图片发送，其他文件以 @ 引用交给 Agent。
- 项目可以重命名：在侧栏项目分组上右键，或在「设置 → 项目」中修改，只改 Curia 里显示的名字。
- CodeArts 的模型列表显示倍率和上下文大小，可切换推理强度；输入框开头输入 `/` 可选它的命令和技能（感谢 @javalover123 贡献）。
- 更新后首次启动可查看本次更新；状态栏统一提示应用、插件和 Agent 的可用更新，设置中同步显示数量。

### 改进

- 电脑和手机上的 Cursor、DeepSeek Harness、Antigravity、Gemini CLI 和 CodeBuddy 图标更新为对应品牌样式。
- 设置中的「运行」和「权限」合为「运行与权限」，页内分区查看和调整。
- 设置中的会话、聊天命令、会话导入和项目统一归入「工作区」，「Agent」分组改名为「智能体」，「扩展」移到「集成」之后。
- 设置 → 插件 分为「已安装」和「推荐插件」，推荐列表支持搜索；「从其他位置安装」按需展开，默认选择 GitHub Release。
- 智能体配置按基础、协作和平台分区编辑，保存操作始终可见；未保存的草稿离开后可继续。
- 只装了 ChatGPT 桌面版时，「设置 → 本机 Agent」可一键安装 Codex CLI。
- 服务商入口明确标注「沿用本机配置」，Claude Code 和 Codex 的就绪状态可区分本机服务商与登录账号。
- DeepSeek Harness 新增支持 0.2.2-rc.4 和 rc.5，保留 rc.3；更新的版本 Curia 也会直接尝试运行。
- 「设置 → 集成」的回写规则改为按平台从下拉框选状态，平台不支持的选项不再显示。需更新来源插件。
- 来源同步失败时分开提示「插件调用超时」和「已取消」，不再笼统地说「已取消或超时」。
- 检查器页签增加图标，面板较窄时只显示图标，悬停可看名称。
- 后端在 WSL 或远程服务器上没有 Node 24 时，Curia 会自己装一份；两者都支持 Ubuntu 20.04（感谢 @llleeeooo666 贡献）。
- 会话多的项目里切换分支更快，切完能更早发消息。

### 修复

- 内置浏览器打开 V2EX 等网站时，不再一直卡在 Cloudflare 的「验证你是真人」。
- 在内置浏览器里从其他网站跳到 Google 登录（如 V2EX 的「Sign in with Google」）不再让 Curia 闪退。
- 内置浏览器里用 Google 账号登录网站不再提示「此浏览器或应用可能不安全」。
- Windows 连接 WSL 后端时，不再弹出两个常驻终端窗口；退出应用后后台任务仍继续运行（感谢 @llleeeooo666 贡献）。
- 后端在 WSL、远程服务器或 Linux 版本机上运行时，不再因「系统库太旧」起不来；首次启动较慢也不再误报「后端没能启动」。
- WSL 和远程服务器上装好的后端和 Node 不再归其他系统账号所有。
- macOS 上用 nvm、bun 等安装的 Codex 等 Agent 不再检测不到。
- Codex 使用 CC Switch 等工具配置中转 API 后，不再被误提示需要登录账号。
- Windows 上 DeepSeek Harness 桌面版排在前面时，Curia 会选用已安装且能启动的 npm 版。
- 手机新建会话时，电脑新增的 Agent 不再导致整个列表加载失败；加载失败时可直接重试。
- 切换分支等 Git 操作进行中发出的消息不再直接失败，会等操作结束后发出。
- 会话移交时，输入框里的图片不再留在草稿中，会随补充说明一起发给接手的 Agent。
- 用 GitHub 地址安装的插件「检查并更新」时不再报「Release 必须有一个插件 ZIP」，同一仓库里别的插件发版也不会挡住更新。
- 设置中的插件更新按钮会显示更新进度，完成提示不再出现在页顶，而是留在对应插件下方。
- 插件可区分社区限流和 Cloudflare 验证，遇到验证页时能提示在插件登录浏览器中完成验证。
- 会话很多时，Git 面板不再长时间停在「正在读取项目…」。
- 从禅道导入的任务，Agent 不再被要求写发不出去的事项总结。

## 0.21.8 — 2026-11-22

### 新功能

- 支持 CodeBuddy：在终端登录中国站或国际站后即可在会话、任务和定时里使用，也能接着聊终端里的会话；还可在 设置 → 账号 添加两站的 API Key 账号。
- 支持华为云 CodeArts：设置华为云访问密钥后即可在会话、任务和定时里使用，可选自动、规划、只读等模式。
- 智能体可以接入 Lark（飞书国际版）：在智能体配置页的「聊天平台」里点「添加 Lark」，用法和飞书一样。
- 聊天平台接入可开启「允许创建任务」：智能体按工作指令将明确需求收进授权项目的任务，保留提问人和原文，由你开始执行。
- Windows 上可以让 Curia 在 WSL 2 的发行版里运行（设置 → 后端位置），直接用发行版里的项目、git 和 Agent。发行版里要有 Node 24 以上。
- 提供 Intel 芯片 Mac 的安装包（macos-x64.dmg），可在发布页下载。
- 侧栏可收成图标窄栏：会话列表和页面合成一张卡片，标题栏放搜索、在工作与等你的数量、新建和面板开关。
- 会话输入框下方可以为 Claude Code、Codex、CodeBuddy 单独选账号，会话中途也能换，之后一直用它。
- 设置的「会话」里新增「已归档」页：按项目列出已归档的会话，可单选、全选或整个项目勾选后一起删除。
- 插件可以自带页面，也能在内置浏览器登录站点，用独立会话读取内容、上传图片和提交回复，退出时单独清理登录状态。
- 手机上点开聊天里的图片（含预览图）后，可点右上角的下载按钮保存到手机相册。
- 手机聊天页顶部显示会话的上下文用了多少（如「上下文 42%」），快满时变色。

### 改进

- 左下角「反馈」可选择加入交流群或前往 GitHub 提交 Issue。
- 从 GitHub 安装插件只需填写项目地址；最新正式版有多个包时再选择。
- 定时列表明确显示已启用、已暂停或仅手动，自动运行开关与「立即运行一次」分开显示。
- 发送消息后立即播放飞入动画；发送失败时可在原消息下方重试。
- 会话列表中等待确认或回答的列表项以淡色背景缓慢呼吸，提醒处理被阻断的会话。
- 设置 → 支持与反馈 的「交流」显示作者微信二维码，扫码加好友即可进交流群。
- 设置 → 外观 的渐变背景精简为 Sea Glass 和 Funky Fresh 两款。
- 小屏窗口中的设置菜单栏更窄，为右侧设置内容留出更多空间。
- 设置里的「更新」现在排在「存储」前面。
- 会话标题栏的上下留白略小，聊天区域更紧凑。
- 离开插件页面后 10 分钟内回来，页面原样还在，不再重新加载。
- 插件侧栏入口可显示各自的图标，收起侧栏后也能区分不同插件。
- 新人引导浮在状态栏上方，不再把上面的页面顶上去。
- 手机会话列表不再只显示最近 50 个会话，滑到底会接着显示更早的。

### 修复

- 内置浏览器里 Cloudflare 的「请验证您是真人」点过后不再反复出现。
- AI 停止自己开启的终端时会同时关闭标签页，不再留下已结束的开发服务标签。
- Claude Code 回答后再更新记忆时，回答不再被折进「工作过程」。
- 聊天平台已能正常回答时，不再误报「提问都会失败」。
- 设置里「从其他位置安装」插件后，按钮旁会显示「插件已安装」并清空表单。
- 来源的设置保存失败时，提示会写出具体哪一项不对，不再只显示「设置不对」。
- 设置 → 账号 不再显示未安装的外部智能体，避免点击无效的登录入口。
- 设置 → 外部智能体 中，独立安装的 Codex 不再被误判为来源未知，可直接检查并升级。
- 追加指令中的项目等引用不再单独占一行，与前后文字自然排列。
- 窗口较宽时，定时页的「电脑睡着时到点不会运行」提示与页面内容对齐。
- 会话列表右侧的分隔线在聊天标题处不再变细。
- 手机上很长的问题和确认不再挡住「提交回答」和「允许」，卡片内容可以上下滑动。

## 0.21.7 — 2026-11-16

### 新功能

- 智能体可以接入 Slack、飞书和钉钉：同事在群里 @ 它提问或发截图，它只读你选中的项目来回答；Claude Code、Codex 和 Pi 都支持。在智能体配置页的「聊天平台」里添加。
- 手机可经你自己的服务器，或服务器上的 Curia 中转连回电脑，手机上不用装别的：在 设置 → 手机 → 连接方式 里设置。
- 手机上能看各 Agent 的额度、把聊天移交给另一个 Agent，新建会话和任务时可以选多个项目。
- 设置 → 存储 可以看附件和图片占了多少空间，并清理没人用的；删除会话或任务时顺带删掉只有它用过的图片。
- 开发型智能体可设置「委派时的权限」，委派给它的工作按这个权限运行；在编辑智能体时选择。
- 群聊的每位成员可以单独选择模型服务商及其模型。

### 修复

- 从聊天切到定时、总览等页面时，右侧工具栏自动收起，不再挤占页面空间。
- Claude Code 用 1M 上下文的模型时，不再显示成 claude-opus-5-5[1m] 这样的原始名称。
- DeepSeek Harness 0.2.2-rc.3 下不再无法选择模型。
- Cursor 的执行步骤清单不再显示为原始 JSON，勾选状态随执行进度更新。
- 检查器里查看文件变更时，返回和文件名固定在顶部，往下滚动仍能返回。
- 智能体配置页的「保存」「取消」不再悬浮遮挡表单内容。
- 被委派的智能体请求授权或提问时，手机上不再看不到。
- 手机 App 切回前台或指纹解锁后，顶部状态栏图标不再变成看不清的白色。

### 改进

- 聊天平台的提问记录可展开看问题、回答和读取记录，失败时写明原因；Curia 后台版本太旧时会提前提示。
- 归档会话时，它委派出去的会话一起归档、一起恢复；删除时一起删除。
- 新会话选不了模型时，模型栏会写明原因，点「去设置」即可处理。
- 手机上能看到 Agent「预览」的图片，点图片可全屏放大；电脑上预览过的图片在原文件删掉后也还能看。
- 手机打开时自动检查新版本；「新会话」「新建任务」改为底部悬浮按钮。
- Claude Code 只读工作（只读委派、团队只读成员）读项目外的文件不再询问。
- 设置 → 手机 的设备列表里，在线的手机名字前有绿点。
- 智能体配置页的外部智能体、模型和服务商并排显示，窄窗口自动换行。
- 设置 → 外部智能体 的「可安装」默认展开。

## 0.21.6 — 2026-11-13

### 新功能

- 新增 Android 手机端：在 设置 → 手机 扫码配对后，可在手机上查看会话、回答确认、发消息和图片、新建和开始任务，还能设置推送提醒。
- 来源设置支持「新问题自动排查」：新问题自动进入排查会话，可选项目、Agent、权限模式和每日上限，在收件箱查看状态和排查记录。
- 收件箱可就地查看问题原文、附件图片和评论，宽窗口并排、窄窗口弹窗，可直接进入会话排查或导入任务。
- 智能体可固定在侧栏「智能体」下方，点击继续最近的会话；从智能体开新会话时直接用它的配置。
- 聊天命令可固定到会话输入框上方（最多 3 条），带参数的点一下填入、不带参数的直接发送；在 设置 → 聊天命令 里点「固定」。
- 内置浏览器的网站确认可选「始终允许这个网站」，之后所有会话都不再询问；在 设置 → 集成 → 浏览器 里可以移除。
- 状态栏最右端新增「反馈」按钮，点击直接到 GitHub 报告问题或提建议。

### 修复

- 设置里的配色等外观选项不再在升级或重启后变回默认值。
- 会话多时，切换或新建分支不再要等很久。
- 从来源发起排查时，粘贴或拖入的图片不再隐藏或漏发。
- Claude Code、Codex 只剩后台命令在跑时，可以切换模型和推理强度，新消息不再排队。
- 进入会话时，HTML 预览里的视频和音频不再自动播放。
- 已安装的插件更新、停用或启用后，不再排到列表最后。
- 聊天命令经 Tab 补全后，光标会移到末尾，可直接输入参数。
- 智能体会话不再提供移交，始终使用该智能体指定的 Agent。

### 改进

- 新建会话时记住你为每个 Agent 选的权限模式、模型和推理强度，下次新建默认用它们。
- Git 与「文件」「浏览器」共用右侧面板，可调宽、放大或在独立窗口打开，⌘G（其他系统 Ctrl+G）打开或收起。
- 切换或新建分支时选好就关闭弹窗，切换在后台进行，分支栏显示进度。
- 从来源发起排查时，创建页突出问题标题和编号，首次指令上方显示引用的问题，点击可打开原问题。
- 会话列表中，来源排查会话显示来源图标和编号；悬停详情里项目只显示名称。
- 输入框上方的「来源更新」改为「评论更新」；交给 Agent 时评论里的图片一起附上（Jira 需更新插件到 1.3.0）。
- 在收件箱查看问题详情时，图片只用于显示，不再保存到本机。
- 选择项目的列表只显示上级目录（主目录缩写为 ~），完整路径悬停可见。
- 总览 → 统计可以点 Agent 图标，只看某个 Agent 的用量。
- 新建会话时，项目不是 Git 仓库就不再显示「新 worktree」。
- 查找下一个、上一个改用 F3、⇧F3，或查找框里的 Enter、⇧Enter。
- 设置页各项按分组放进卡片，左侧菜单与主界面侧栏同宽，进出设置时内容不再左右跳动。
- 图标更统一：会话入口改用空心方气泡，智能体卡片操作改为图标按钮，消息流的文件图标与「文件」面板一致。
- 底部状态栏空间不足时，右侧操作只留图标和悬浮提示。

## 0.21.5 — 2026-11-09

### 新功能

- 任务可以一键创建 GitHub PR：自动推送分支、拟好标题和说明，可搜索选择合入的远端分支；任务卡片和会话行显示 PR 状态，Agent 自己开的 PR 也认得出来。
- 检查器新增「PR」页：看检查、评审和能否合并，失败的检查和评审意见可交给 Agent 修；PR 可在 Curia 里合并，合并后可自动接受任务。
- Agent 可以查询任务的 PR 状态，也可以为任务开 PR；不自己询问工具权限的 Agent（如 Codex）会先在对话里请你确认。
- 来源 issue 的新评论会同步到关联任务和排查会话，在检查器的「来源更新」里查看后可交给原会话继续处理。
- 归档或删除会话时可顺手清理它的 worktree（分支保留）；已归档、已删除会话的 worktree 默认 7 天后自动清理，有改动或自己放的文件时保留，可在设置 → 会话里调整。
- 服务商的模型改用表格编辑：可从接口获取或批量粘贴，每个模型能填显示名称、上下文、最大输出、思考档位和是否支持图片。
- 服务商新增 CLIProxyAPI 预设；可设置额外请求头，可选择标题、翻译、提交说明这类小任务走不走它。
- 右侧文件面板可以把文件、划词和评论加入会话，源码选区附带行号。
- Codex 回复中的交互预览可直接显示在会话里，支持切换设计方案、调整参数和保存交互状态。
- 技能页新增「本机技能」，列出 Agent 自己从全局目录加载的技能。
- 收件箱同步到新 issue 时，窗口不在前台会弹系统通知。

### 改进

- 应用图标换为青绿底的半身蚂蚁，配上发光触角与悬浮神经连接。
- 从收件箱排查问题时立即进入会话，显示拉取进度、失败可重试；附件图片较慢时 Agent 先按正文开始，并记住你为每个 Agent 选的权限模式。
- 会话列表用头像外环显示运行、等待确认、失败和未读状态，任务行也一样。
- 服务商上标了支持图片的模型，在 Pi、OpenCode、DeepSeek Harness、ZCode 里也能收图片。
- 修改服务商的接口地址时需要重新填 API Key，已存的 Key 不会发往新地址；「测试连接」一次只发一个请求，碰到拒绝或限流就停。
- 额度用完后的自动继续，连续 3 次都又撞上额度时会停下，不再整晚每 15 分钟重试。
- Git 从左侧栏移到底栏，紧挨「文件」；底栏的浏览器和终端没有数字时显示名称。
- 设置里「翻译」并入「会话」，「更新」移到「其他」最前。
- 明确要求时，Agent 可以修改知识库里已有的笔记；没要求时仍只新建或追加。
- 会话列表里右键智能体的会话，菜单里是「编辑智能体」，不再是会复制出一份的「保存为智能体」。

### 修复

- 切换分支后发的带引用消息，引用不再显示成原始标记文字。
- Codex 调用 MCP 工具时的确认卡片不再把全部参数堆进标题。
- 内置浏览器「常去页面」里的网站图标不再偶尔显示成裂开的图片。
- 输入框聚焦时不再出现两层边框。
- 取消勾选「额度恢复后自动继续」的额度卡片，点「立即重试」不再报错。

## 0.21.4 — 2026-11-04

### 新功能

- 聊天回复、计划和 Markdown 文件预览支持六款主题，可在设置 → 外观 → Markdown 中切换并实时预览；也能自定义 CSS、导入导出，或安装社区主题。
- 设置 › 服务商新增 DeepSeek（按量计费）预设，填入 API Key 即可让 Claude Code、Codex、OpenCode、Pi 和 ZCode 使用。
- 文件和文件夹可直接拖进聊天和新会话的输入框，按路径引用，和 @ 选的一样。
- 粘贴超过 4000 字的长文本会存成文件，显示为「粘贴的文本 · N 行」，Agent 按需读取，不再整段塞进消息。
- 任务的聊天也列在会话列表里，带任务图标和状态，可置顶、可搜索；已完成、已废弃的在「已归档」组里。
- 自建智能体有了自己的机器人头像，显示在会话列表、智能体页面、委派卡片和 @ 引用里。
- 检查器够宽时，文件 diff 左右并排显示，也可固定为统一或并排；并排时照样能按行评论。

### 改进

- 会话列表更好认：普通会话以 Agent 图标打头、状态标在右下角，与智能体的聊天显示机器人头像；上下文占用用小电量条加百分比显示，悬停可看 token 数。
- 新安装的 Curia 让预约、例程无人值守时默认「全部放行」；已有用户保留原设置，可在设置 → 权限切换（切换时会确认）。
- 无人值守运行中 Agent 向你提问时会先提醒你，10 分钟没人回答再按合理假设继续，不再直接跳过。
- 预约运行的「自动接受编辑」改名「稳妥」，按各 Agent 自己较谨慎的模式运行。
- Markdown 主题不再覆盖「阅读与聊天」里的字体、字号、行高、段距和内容宽度。
- 检查器「变更」里的文件可在平铺和按目录的树之间切换。
- 内置浏览器里会话占用的标签页用 Agent 图标标出，不再挤占网页标题。
- 设置 › 服务商里「套餐」和模型配置默认展开；快捷键设置里的按键标识更大更清楚；Git 页面提交历史的日期紧挨作者显示。

### 修复

- 用 API Key 或 DeepSeek 等第三方服务运行的 Claude Code 不再被报为未登录。
- 浏览器面板里没在看的标签页不再在后台持续耗 CPU 和 GPU，播放视频或动画的页面也会暂停；智能体操作它时照常运行。
- 内置浏览器里有未保存内容的网页（如 CSDN 编辑器）点后退、刷新时会像 Chrome 一样问你是否离开，不再没反应。
- 在智能体打开的标签页里自己点按钮、打字即算接管，之后的跳转不再变成空白页；自己点开新窗口的链接也不再弹「打开网站」的确认。
- 发送后马上切到别的会话或页面，回来时输入框里不再留着已发出的内容。

## 0.21.3 — 2026-11-02

### 新功能

- 委派大升级：不用先建智能体，@ 菜单就能直接委派本机的外部智能体（如 Codex），显示剩余额度；开发委派可在独立 worktree 里做，几个同时进行、主会话不用等；失败或取消的委派可以「继续」。
- 主 Agent 委派时能看到对方可用的模型和推理程度，按活的难易自己选，委派卡片上标出这次用的模型。
- 群聊新增「分工调研」和「起草评审」：主持人拆题、成员分头调研后汇总报告，或一人起草、其他人评审修订到通过；新建群聊时按你的问题自动选讨论方式。
- macOS 上等你回答的请求从刘海长出灵动岛，外接屏浮在屏幕顶端；可设为「始终」常驻，显示在跑、有新回复和等你的 Agent。
- 浏览器、文件和终端可以各自打开成独立窗口，拖到另一块屏幕或全屏。
- Git 页面新增 Cherry-Pick、Revert、修改上一次提交（Amend）和带保护的强制推送；操作失败或冲突时可一键交给智能体处理。
- 导入会话支持 Cursor、OpenCode、Pi、Kimi Code、Gemini CLI、DeepSeek Harness、Antigravity 的历史，可恢复原会话或接着聊。
- 每个项目自动分配颜色，侧栏、聊天页头和项目选择器中一致，可在设置 → 项目中修改。
- 内置浏览器记录浏览历史：没有标签页时列出常去的页面，地址栏输入时按历史补全。
- Agent 一次展示多张图片或页面时合成一张卡片，可并排、拖滑块对比、切页签或看缩略图网格。

### 改进

- 新建会话和新建群聊合成一个新建页；群聊并入侧栏的会话列表，悬停可看讨论方式、成员和进度，⌘K 也能搜到。英文界面里统称「Chats」。
- 群聊成员和委派智能体的批准请求、提问直接在群聊页或主会话里处理，委派结果交回时显示为可展开的一行，几个同时完成的合成一条。
- 侧栏会话列表按项目显示成目录树，项目统一显示为打开的文件夹；分组折叠后显示等你处理、新回复、异常和运行中的数量。
- 文件、浏览器、终端和端口面板贴边显示，拖左边框调宽；单个会话的检查器贴着整个会话显示。
- 底栏图标在使用中着色高亮；文件按钮带文字，有未提交改动时显示文件数。
- 用量卡片的进度条标出时间进度，用得快慢一眼可见，各项额度顺序固定；全员重置预告最多两行。
- 删除、清理、丢弃修改等确认改用应用自己的对话框，按钮直接写明要做的事；Worktree 清理逐个进行并显示释放了多少空间。
- GitHub、Jira、Linear 和禅道插件统一从插件仓库安装、各自更新，沿用已有登录和设置。
- Git 页面的图标与 IntelliJ IDEA 一致；被占用分支悬停可看处理步骤。
- 委派改为通过 @ 点名智能体发起，输入框上方不再有「委派」按钮；任务页头不再单独放移交按钮和 Agent 选择器，换 Agent 用输入框里的选择器。
- 内置浏览器：收藏星标移进地址栏，页面尺寸改为图标按钮，共享页面时会话按最近使用排列。
- 设置 → Pet 的大小最低可调到 60 px；设置 → 支持与反馈新增「关于名字」。
- 发布页的安装包文件名标明系统（macos、windows、linux），发布说明里按系统列出下载链接。

### 修复

- 内置浏览器切到手机或平板尺寸后，Google 等网站不再仍显示桌面版布局。
- 文件树里展开文件夹时，不再突然滚回当前打开的文件。
- 群聊成员的发言没发出去时，下一次不再漏掉其他人的新发言。
- 主 Agent 已经看过的委派结果，不再重复交回、让主会话多跑一轮。
- Cursor 和 Codex 调用 MCP 工具前请你确认时，卡片标题不再是原始参数。
- 先自己打开网站、再点「允许一次」后，智能体重试时不再重复请求授权。
- 额度建议不再忽略全员重置预告和已有重置卡。
- 软陶宠物切换到敲电脑姿势时不再突然变大。
- 导入会话不再列出已归档的会话。
- 已下载但还没安装的更新被更新的版本取代后，旧安装包会自动删掉。

## 0.21.2 — 2026-10-30

### 新功能

- 提供 Linux 版（x64）：发布页附带 AppImage 和 deb 安装包，AppImage 和 macOS、Windows 一样在后台自动更新，deb 提示下载新版本。
- 支持 Gemini CLI：在聊天和任务中切换模型与权限模式、审批计划、使用 MCP，并查看每轮用量和每日额度。
- 新增独立「Git」页面：按项目和 worktree 管理分支、标签与最近使用，支持搜索、键盘导航、右键操作和普通分支变基。
- 按 ⌘K 搜索会话、任务、智能体和文件，会话也能按消息内容找到；不输入时列出最近的会话和任务。
- 新增全局「文件」面板（状态栏按钮或 ⌘E），跟随当前会话的代码目录并显示分支，也可选其他项目。
- 输入框的 @ 菜单可以引用历史会话，当前 Agent 按需读取参考；发送后的引用可点击打开原会话。
- 聊天中的 Agent 可通过内置 MCP 创建和修改智能体、团队、定时任务、例程和聊天命令，并查询、安装和启用技能。
- 内置浏览器：地址栏星标收藏网页并可从 Chrome、Edge 导入；新增下载管理、控制台与网络面板；选中文字、元素和截图可加入会话草稿。
- 自己打开的浏览器标签页可共享给指定会话的 Agent，随时停止共享并保留页面；Agent 也能向网页上传本地文件。
- 设置新增「快捷键」，按场景列出各项操作，可修改、禁用或恢复，网页内同样生效；帮助菜单也能直接打开。
- 检查器的「分支」页可星标收藏本地和远端分支，收藏优先显示、可单独筛选。
- 侧栏会话可切换为紧凑样式，鼠标停在会话上可查看完整标题、Agent、项目路径、分支和时间。
- 设置 → 外观 → 侧栏 可以隐藏定时、Git、群聊和收件箱的入口，也能在侧栏右键隐藏。
- 设置 → 支持与反馈新增「分享 Curia」，一键复制项目介绍、推荐语和地址。

### 改进

- 设置页重新设计：外观分为主题、聊天、终端和语言四组并实时预览；用量额度直接显示读数和重置时间；聊天命令、技能和 MCP 可搜索。
- 会话中的工具调用按时间线展示，可展开详情；运行、异常和等待确认各有标记，Curia 自己的工具显示易读的动作和对象。
- 聊天中的文件、会话、智能体引用和网址统一显示为带图标的短标记，点击查看内容，网址在浏览器中打开。
- 同一轮的委派画成一张派发图，光点随各智能体状态流动；委派开发类智能体时，子会话沿用主会话的权限模式。
- 智能体和团队的编辑更省事：技能按仓库分组，可搜索、整组勾选；模板改为弹窗选择，新建时可让 Agent 协助创建。
- 面板开关都改成两个键：⌘E 文件、⌘J 或 Ctrl+` 终端、⌘L 打开浏览器并跳到地址栏。
- 同一个 Agent 的预约在额度充足时可以同时运行，排队时写明排在哪一条后面。
- 切换分支时，被别处占着的分支写明在哪个会话或主目录里，并可跳到那个会话或 worktree 管理。
- 输入框的 @ 菜单可用 ←→ 切换分类，当前分类没有结果时自动停在有结果的分类。
- 用量卡片只在会在重置前用完的窗口下提示大约何时用完，不再逐个窗口列出预测。
- 内置浏览器新建标签页沿用系统默认浏览器的主页。
- 新会话页会提示一项容易被忽略的功能，如 @ 引用历史会话、发到新会话、预约发送。
- 总览的待办默认只显示 6 个会话，其余折叠。

### 修复

- 内置浏览器不再被 Google 登录拒绝，用 Google 账号登录的网站可以正常登录。
- 在预约启动的会话里接着聊，不再挡住同一 Agent 后面的预约。
- 预约批准计划后，计划确认框收起、可点「现在处理」提前确认；到点前已处理的计划不再让 Agent 再开工一次。
- 额度用完卡片的「移交给」按钮不再弹出空白黑框，并会选一个还有额度的 Agent。
- 会话标题栏的分支面板随分支名变宽，长分支名不再需要左右滑动才能看全。
- 后台命令过长时自动省略，停止按钮不再被挤到下一行。
- Agent 在终端运行命令时，「在终端查看」不再单独占一行、和命令错开。
- 内置浏览器地址栏按钮的悬浮提示不再被网页遮挡。

## 0.21.1 — 2026-10-28

### 新功能

- 新增「智能体」：保存角色、模型、技能与 MCP 配置为「我的智能体」，直接聊天或加入团队；新建时可选代码探索、审查、根因分析、测试验证和技术规划模板。
- 会话可委派给其他智能体：从输入框上方发起，聊天里的委派卡片实时显示进度，完成后自动收到结果；记录集中在检查器「委派」。
- 支持 Kimi Code：在聊天和任务里使用，切换模型、思考级别和权限模式，审批操作并恢复会话，也可接入 MCP 工具。
- 设置 → Pet 新增「创作自己的宠物」指南，说明素材规范与制作、预览流程，可通过 Issue 提交作品申请推荐。

### 改进

- 改名：设置里的「本机 Agent」改为「外部智能体」，「小队」改为「团队」。
- 新建会话只需选外部智能体；从「智能体」页点「开始会话」时显示所用智能体，点 × 可改为直接使用。
- 输入框的 @ 菜单按智能体、文件和项目分标签，显示匹配数量、图标和摘要。
- 「定时」页和「智能体」页布局一致：顶部切换定时与预约，模板改为卡片，规则的暂停和删除收进「…」菜单。
- 聊天中的链接与相邻中文留出轻微间距，独立外链显示打开图标；你发出的消息里的网址也可以直接点开。
- 聊天中的浏览器卡片在标签页关闭后仍保留最后的页面信息，「打开」改为「已关闭」。
- 检查器只在用到时显示「委派」和「小助手」标签。

### 修复

- macOS 更新后不再以「.Antumi-previous-…」的名义反复请求访问文稿等文件夹。
- 切换到含 Mermaid 图的会话时，聊天页不再左右抖动。

## 0.21.0 — 2026-10-26

### 破坏性改动

- 单独运行 core 的（如从源码启动），需要和桌面端一起更新才能连接；用安装包的照常升级即可。

### 新功能

- 支持 ZCode：在聊天里审批、回答提问和批准计划，切换模式、模型和思考强度，也能放进群聊、小队和定时任务。
- ZCode 也能用设置 › 服务商里的编程套餐；设置 → MCP 可以导入它配置的 MCP 服务器，设置 › 导入会话可以导入在 ZCode 里跑过的会话。
- 用量额度和底部用量栏显示 ZCode 所用 GLM 编程套餐的 5 小时、每周和每月额度（需在 ZCode 里配置套餐 API key）。
- 后台自动更新默认开启：下载好后点左下角「安装并重启」，或等下次启动时安装；可在 设置 → 更新 里关闭。
- 首次打开时，新手引导和总览会列出本机最近的 Claude Code、Codex 会话，点「接着聊」即可导入并继续。
- 会话输入框按 ⌘⇧↩，或在发送按钮上选「发到新会话」：以当前配置开新会话并发出这条消息，原会话照常运行。
- 设置新增「支持与反馈」，集中提供 Star、项目地址和问题反馈，左下角帮助菜单也能直达。
- 设置 → 用量额度支持单独选择哪些 Agent 在底部状态栏显示使用情况。

### 改进

- 新会话默认在第一轮结束后自动总结标题，可在 设置 → 会话 → 会话标题命名 里关闭。
- 设置重新分页：「本机 Agent」只管安装和登录，运行、权限、会话各成一页，技能和 MCP 归入「扩展」；「关于」改名为「更新」。
- 鼠标停在发送或停止按钮上，会列出此刻可用的发送方式和快捷键，也能直接点选。
- 「保持电脑唤醒」默认改为「有工作或预约时」，已有设置保持不变。
- 新建会话页的「推荐」标签移到卡片右上角，各 Agent 卡片一样高、额度对齐。
- 设置 → 技能 的仓库默认折叠，去掉重复的标题；本机 Agent 的「可安装」默认折叠，一个都没装时仍然展开。
- 会话分支菜单里点 Push 后弹窗立即关闭，显示「正在推送」直到完成。
- 宠物工作时坐在各自风格的小电脑前打字。

### 修复

- Codex 需要批准才运行的后台命令，在后台运行中也能单独停止了。
- 定时任务自动选择 Agent 时不再选中未登录的 Agent。
- 后台断线时启动失败的会话，其 Agent 进程不再在重连后继续空跑。
- 回合结束时 Agent 先写总结、再记待办，总结不再被收进「N 步」的折叠里。
- 拖动检查器分隔线时，攀在上面的宠物会落到下方平台，不再悬停在旧位置。

## 0.20.1 — 2026-10-25

### 新功能

- 桌面宠物：在 设置 → Pet 选择软陶、MOSS 毛毡或漫画宠物，可调大小和活跃程度、拖拽，并随 Agent 状态变化；其他宠物按需下载。
- 首次使用时，宠物帮你检查 Agent 是否装好可用，说明登录或服务商配置，并询问是否接入任务来源；之后可在左下角「帮助 → 检查使用环境」继续。
- 设置 → 技能 新增「搜索技能市场」：搜 skills.sh 上的技能，一键安装它所在的仓库。
- 设置 → 技能 支持按仓库选择全部启用或自选技能，默认适用全部兼容 Agent，也可指定；更新前可预览技能增删改并回退。

### 改进

- 左下角新增帮助菜单，集中提供使用指南与环境检查。
- 使用指南更简短：前四步配上设置页截图，点「设置 → …」直接打开对应设置页。
- 总览「统计」改成卡片排版：新增金额、缓存命中、每日 token 与金额对照和两个占比环，活跃度图居中。
- 设置 → 技能 里推荐、搜索市场和填地址安装改成标签切换；推荐列表新增 Diagram Design 图表设计技能。
- 设置 → 本机 Agent 只在有新版本时显示升级，「运行」里只为已安装的 Agent 列出并发数。
- 设置 → 本机 Agent 里 Antigravity 未下载时说明要下载的是 ACP 服务，长安装命令收进「详情」。
- 设置 → 服务商 的套餐卡片里地址只占一行，过长时省略，悬停可看全。

### 修复

- 开着 VPN 时检查更新不再报「GitHub 403」；连不上 GitHub 时提示换个网络重试，不再只显示错误代码。
- VPN 用系统代理时，安装插件不再报「fetch failed」；连不上时会说明是哪个地址、什么原因。
- Windows 上安装更新不再被空闲待命的 Agent 挡住；被挡住时列出是哪个终端或会话，可直接打开或关闭。
- Windows 上安装插件不再因杀毒软件正在扫描新文件而失败。
- Windows 任务栏和开始菜单里的 Curia 图标不再比其他应用小一圈。
- 回复里链接到的图片在对话中完整显示，不再被放大和裁掉两边。
- 根目录放着 SKILL.md 的单技能仓库，或按多层目录分类的技能仓库，不再安装失败。
- 推荐和填地址安装同一 GitHub 技能仓库时不再因地址写法不同而重复安装。

## 0.20.0 — 2026-10-23

### 破坏性改动

- Jira 来源不再内置：升级后在 设置 → 插件 安装 Jira 插件，原有配置和导入记录会保留；已装的 GitHub 插件照常可用。
- 单独运行 core 的（如从源码启动），需要和桌面端一起更新才能连接；用安装包的照常升级即可。

### 新功能

- 支持服务商：在设置 › 服务商里接入火山方舟、智谱 GLM、阿里云百炼等编程套餐，新建会话或任务时选用（Cursor 暂不支持）。
- 支持登录多个 Claude、Codex 账号：在设置 › 账号里添加，状态栏的用量卡片里一键切换、分账号显示额度；额度用完时自动换下一个账号接着跑。
- 支持 Pi（需要 0.99 以上）：有默认、自动、规划和只读模式，也能放进定时和例程，还能用设置里的服务商；列出可用的模型和推理强度，每轮显示 token 和花费。
- 支持 DeepSeek Harness（0.2.1-rc.2）：聊天、恢复、规划审批、多项目与定时运行，也能使用设置里的服务商、MCP 和技能。
- 支持 Google Antigravity：在 设置 → 本机 Agent 一键下载，用 Google 账号聊天、恢复会话、切换 Gemini 模型和思考强度。
- 设置 → MCP 可以导入 Antigravity 里配置的 MCP 服务器。
- 用量额度和底部用量栏显示 Antigravity 的 5 小时和每周额度，含 Claude、GPT 共用的额度。
- 设置 → 插件新增推荐列表，可从 GitHub 下载并安装 GitHub、Jira、Linear 和禅道插件。
- 提供任务来源插件 SDK 和模板，可在独立仓库开发来源插件，打包后从「设置 → 插件」安装。
- 设置 › 导入会话：勾选在终端里跑过的 Claude Code、Codex 会话导入，保留之前的对话，在原目录里接着聊。
- 任务详情的依赖项下可开启「自动执行」，全部依赖完成后自动开始任务，并在预约中查看等待和启动结果。
- 任务看板用箭头连线显示依赖关系，悬停或聚焦任务卡片时突出相关连线。
- 任务详情的「起点」里可把附加项目设为「只读参考」：Agent 只读不改，也不为它建 worktree，非 Git 文件夹也能加。
- 总览统计纳入本机 Claude、Codex、Cursor、OpenCode 的用量，可按模型、账号和来源下钻；额度卡片显示耗尽预测。
- 设置 › 用量额度支持按账号定时预热、重置后预热，以及 Codex 周额度耗尽或重置卡临期时自动用卡。
- 设置里的「已安装的 Agent」支持检查 CLI 版本并一键升级，可在内置终端查看进度，升级后自动验证版本。
- 后台运行的命令和子 Agent 可以单独停止：对话底部「后台运行中」和命令卡片上点「停止」（Claude Code、Codex）。
- 第一次打开 Curia 时显示新手指导，按步骤带你装好 Agent、服务商、账号和任务来源；之后可在设置 › 关于里再打开。
- 检查器的 Git 页可以「从远端更新」分支：不用切换就能快进，当前分支分叉时可选合并或变基，未提交的改动会先暂存再放回。
- Git 页的 Push 列出要推送的提交，推到不同名的分支时醒目提示；被拒时可选合并或变基后自动重推。

### 改进

- 侧栏的会话默认按项目分组。
- 侧栏分组后每组先显示 6 条会话，点「显示更多」每次多显示 6 条，「收起」折回。
- 用量卡片的全员重置来源说明收进悬停图标，公告链接区分「预告来源」和「上次来源」。

### 修复

- Codex 生成的图片不再从对话里消失，会直接显示在「生成图片」卡片中。
- 在总览「需要我」里允许 Cursor、OpenCode 的审批，不再提示「这里用不了这个选项」。
- 推送不再改掉分支原有的上游，会话里一键推送也不再推到不同名的远端分支。
- 英文界面里「预约」按钮不再显示成 Schedules。
- 没有计划的会话里，预约发送不再提示「留空就按计划开始实现」，也不能空着预约。

## 0.19.5 — 2026-10-21

### 新功能

- 有新版本时状态栏会提示，点「下载并安装」就自动装好并重启；正在跑的 Agent 不受影响（Windows 要等它们停下再装）。

### 修复

- Claude 的 Monitor 显示成后台命令：标题是它的说明，展开是命令本身。
- Cursor 和 OpenCode 的命令卡片只显示命令，不再是一段 JSON。

## 0.19.4 — 2026-10-21

### 新功能

- 支持 OpenCode（需要 OpenCode 2，1.x 会提示升级）：有 Build、Plan 和只读模式，还有「自动」和「全部放行」，所以也能放进定时和例程。模型和推理强度只列 OpenCode 会话里真正可用的，每轮显示用了多少 token 和花费；从最新一轮分叉时直接用 OpenCode 自己的分叉，记得之前的上下文。Curia 的预览、浏览器、终端和待办工具在 OpenCode 里照常可用，跑终端命令前在聊天里确认。
- 看得出后台在跑什么：Agent 放到后台的命令在对话里单独一行，带「后台」标签，回合结束后也不收起来。对话底部那行直接写出它是什么；有几个时点开是一个列表，能看到每个是什么命令、跑了多久，点一行跳过去。Agent 给命令设了时长上限的，显示几点到上限，剩 5 分钟内会提醒；被上限停掉的写明「跑满上限，被停止」，不再只写「已中断」。Claude Code 和 Codex 都支持。

### 改进

- 浏览器操作只剩一个放大的示意窗：上面是这一轮还开着的标签页，点标签或地址栏旁的「打开 ↗」就在浏览器面板里打开那一页。每个标签页一张的页面卡片去掉了，同一地址的两个标签页不再看起来像重复；Agent 关掉的标签页从示意窗里消失，全关了只剩一行说明，不再留着点了没反应的「打开」。
- 定时、例程和预约消息无人值守时不再停下来等确认：以前自动模式下 Claude 跑命令前要问、Codex 越出沙箱前要问，运行就一直停在「等你处理」。现在 Curia 按这次运行的模式代为回答：全部放行时允许，自动模式下拒绝并让 Agent 换个做法，提问让它自己假设并写明，计划直接通过。你在那条会话里发消息或回答过一次之后，请求又改回等你处理。

### 修复

- Codex 留在会话里继续跑的命令（比如开发服务器），回合结束后不再被当成空闲：以前 Curia 会在 30 分钟后结束 Codex，把这个进程一起停掉。
- core 重启后，Codex 和 OpenCode 会话里终端命令的确认卡片和你的回答不再从聊天里消失。

## 0.19.3 — 2026-10-20

### 新功能

- 界面支持英文：设置里可以选简体中文、English 或跟随系统语言，切换后立即生效，输入框里没发出的草稿保留。桌面端文字、系统菜单、任务来源的登录流程和 Agent 介绍都有英文；Agent 的回复和翻译设置不受影响。

### 改进

- 关闭页面后统一回到总览：收件箱、小队、会话、群聊、定时等页面关闭后不再落到任务看板或空白的「请选择」页。总览本身不再有关闭按钮。任务（含任务聊天）关闭后仍回到任务看板，设置仍回到打开它之前的页面。
- 项目配置里的 setup 和 check 通过后，自动关掉它的终端标签；失败的保留，方便查看原因。
- 端口面板能找到 Agent 留下的开发服务器了：Agent 在后台起的服务，在 Agent 停止、启动它的 shell 退出后会被系统接管，以前就从面板里消失，只能自己去终端里找进程。现在它仍显示在原来的会话下，可以直接停止。macOS 和 Linux 支持；Windows 仍只认还在进程树里的服务。

### 修复

- 群聊成员不再能用 Curia 里会执行操作的工具：成员本该只读，但 Curia 自己的工具绕过了只读沙箱，成员能在终端里跑命令、在浏览器里点击和输入，还会往你看不到的隐藏会话里写待办。现在成员只拿到只读的终端和浏览器工具，没有待办工具。
- 群聊成员只能用你自己的 MCP 服务器里的只读工具：以前成员能调用写操作，比如新建或修改 Jira 工单。现在只开放标为只读的工具，没有标注的一律当作会写入。普通会话不受影响。
- 英文界面里提交弹框的输入框和按钮不再超出弹框右边，提交相关的英文说明也改得更通顺；定时页的英文名统一为 Routines。

## 0.19.2 — 2026-10-20

### 改进

- 设置 → 本机 Agent 新增「记录待办」开关，默认打开。关闭后立即生效：检查器和总览不再显示待办，正在运行的 Agent 再调用待办工具也会被拒绝。「让 Agent 读你在 Curia 里的记录」关闭后同样立即生效，不再等 Agent 下次启动。
- 回合结束时的「修改了 N 个文件」里，项目外的文件（如 `~/.claude/plans` 下的计划）标为「项目外」，点开直接展开聊天里这一轮对应的编辑卡，不再去检查器的「变更」里提示找不到；一轮只改了项目外文件时不显示「审查」。项目内的文件被还原或提交后，检查器提供「查看本轮的编辑」跳回那次编辑。
- 设置页「任务」分组改名为「Agent」，其中「智能体」改为「本机 Agent」：这组的智能体、聊天命令、技能和 MCP 都是给 Agent 的配置，会话里同样生效。搜索「智能体」仍能找到。
- 侧栏总览、收件箱、定时和任务的计数增加时，徽标外扩一圈光晕并让新数字滚入，只动一次；减少时只换数字。启动加载和系统要求减少动态效果时不播放。
- 用户消息里的图片缩略图统一为与输入框上传图片相同的 64 × 64 方块，发送前后尺寸一致，点击仍可按原始比例查看大图。
- 任务卡片的执行提示精简为状态点和一行当前动作，去掉重复的 Agent 图标和名称，底部项目、Agent 图标和时间保持一致；等待用户时仍明确提示。
- 检查器「变更」、分支和聊天里的代码 diff 支持按文件语言做语法高亮，保留增删底色、行号和逐行评论。语言解析器按需加载。
- 检查器的文件面板支持 PNG、JPEG、GIF、WebP、SVG、AVIF、BMP 和 ICO 图片预览，自动适应面板并显示像素尺寸，点击可缩放和旋转。SVG 可切换编辑与预览，预览包含未保存的修改。

### 修复

- 总览的待办勾选后列表不再跳动：会话按最近一次新增待办的时间排序，勾选不改变顺序；勾掉的项划线留在原位，可再取消，离开总览后才收起。长标题时「N 项」不再折行。
- macOS 应用菜单里的「关于」「隐藏」「退出」统一显示 Curia，原来误用了内部包名 `@antumi/desktop`。

## 0.19.1 — 2026-10-19

### 改进

- 文件树接入 Material Icon Theme 的完整文件和文件夹图标库，覆盖语言、框架、配置、图片、文档、压缩包及特殊文件名，支持深浅色和文件夹展开状态；图标随应用打包，离线可用。
- 文件面板打开 Markdown 时，可在路径栏右侧切换「编辑 / 预览」。预览包含未保存的修改，切换时保留编辑状态，并支持标题、表格、代码高亮、README 中的 HTML 和本地图片。
- 会话页头和侧栏右键菜单新增「同配置新建」：沿用 Agent、项目、模型、推理强度和权限模式，以空白上下文开始，无需重新设置。旧会话保留，已有 worktree 直接复用。
- 会话右键菜单将「移交给其他智能体…」简写为「移交…」，并按整理、新建或移交、归档或删除的固定顺序分组。
- Agent 用预览展示给你的页面或图片，回合结束后不再被收进「N 步」那一行，留在回复旁边，像 Claude 的 Artifact 一样直接能看到。
- 会话列表的条目下方不再重复分组标题已经写了的东西：按项目分组时不写项目名，会话还带着别的项目时只列出那几个（如「+orca、multica」）；按智能体分组时条目不显示智能体图标，图标移到了分组标题上。置顶和已归档的会话照常显示。

### 修复

- 检查器和分支面板里，项目名比左边的文件夹图标和右边的分支标签低了一点，现在对齐了。

## 0.19.0 — 2026-10-19

### 破坏性改动

- 去掉了改名前旧版本的兼容：旧数据目录的自动迁移、旧的环境变量和插件清单写法都不再支持，改名前留下的会话记录也不再按旧格式读取。还没升级过的旧安装要先装 0.18.12 或更早的版本迁移一次。

### 改进

- 移交时可以选接手的 Agent 用什么权限模式启动：在输入框里选了另一个 Agent 后，模型旁边会多出权限模式。默认沿用当前的模式；接手的 Agent 没有这个模式时（比如从 Claude 的「自动接受编辑」交给 Cursor），会预选它自己的默认模式，不会再悄悄换掉。还在规划中的任务移交后仍然只做规划。

### 修复

- Agent 工作时输入框的提示又写对了：「⌘Enter 立刻插入」（Windows 上是 Ctrl+Enter）。0.18.12 里它显示成了一串代码 `${PRIMARY_KEY_LABEL}Enter 立刻插入`。

## 0.18.12 — 2026-10-19

### 新功能

- 支持 Windows：npm、pnpm 装的 Claude Code、Codex（`.cmd` 垫片）现在能直接启动，不经过 cmd；Cursor 的 `.cmd` 改用旁边的 PowerShell 脚本启动。一次性请求（翻译、提交说明、标题）、模型列表和版本检测在 Windows 上也都恢复了。终端默认用 PowerShell（装了 PowerShell 7 就用它）。`pnpm dist:win` 可以打出 Windows 安装包（x64，未签名，在 macOS 上也能打）。

### 改进

- 去掉了界面里的小蚂蚁动画：输入框上方搬箱子的、子 Agent 卡片上送箱子的、归档时扔箱子的、小队页头和空白页里的都不再出现，设置 → 外观里的「小蚂蚁」开关和预览也一并去掉。App 图标不变。

### 修复

- macOS 上从 dmg 装的 App 能发系统通知了。没有开发者证书时，打包原来会留下一个失效的签名，macOS 不允许这样的 App 发通知；现在打包时会补上 ad-hoc 签名。装好后仍要先去掉隔离属性，见 README。0.18.11 及以前的版本要自己重签一次，README 里也有命令。
- Windows 上只读阶段的 Claude 不会再丢掉「不许改」的围栏：盘符路径原来整条被跳过。
- 打包的 App 在 Windows 上能启动 Curia 自己的 MCP 服务了：原来写死了 `/usr/bin/env`。
- Windows 上 git 和后台进程不再一闪一闪地弹控制台窗口；不再显示 Electron 的默认菜单栏；聊天里 `C:\…` 这样的路径能点开、能预览图片，项目路径也会缩短显示；快捷键提示写 Ctrl+Enter 而不是 ⌘Enter。

## 0.18.11 — 2026-10-18

### 新功能

- 项目配置可以在应用里填了：设置 → 项目（原来叫「最近使用」）里，每个项目旁有「项目配置」，填新建 worktree 时要复制的文件（如 .env）、setup 命令（如安装依赖）和 check 命令（提交验收前跑的测试），保存后写进项目里的 .antumi/project.json，建议提交到 Git。自己填的命令不用再确认；列表里也会显示每个项目配了哪几项。任何语言的项目都能用，命令就是在 worktree 里执行的 shell 命令。表单上有「按项目填入建议」：按项目根目录的文件认出 pnpm / yarn / npm / bun、Go、Rust、Python（uv、Poetry、pip）、Java（Maven、Gradle）、Ruby、PHP，填上安装依赖和跑测试的命令；已经给 Superset 或 Conductor 写过 setup 的直接沿用；只填还空着的项。

### 改进

- 聊天页右上角去掉了「移交给其他智能体」按钮，那里只留检查器、分屏和关闭。要移交，在会话列表里右键会话选「移交给其他智能体…」；额度用完时聊天里给出的移交入口也照旧。

### 修复

- 渐变背景下，任务详情内容一长就上下滚不动、上面的内容看不到了：给卡片裁圆角的那条样式把它的滚动关掉了。现在能正常滚动，圆角照旧。
- Codex 会话发不出消息、报「thread … already has an active writer」时，现在会直接说明原因和办法：这条会话的 Codex 线程正被 Codex 应用（ChatGPT 桌面版）或另一个 codex 进程开着，Codex 同一时间只允许一处写入，在 Codex 应用里切到别的对话或退出它再发即可。Agent 没能启动时的报错也不再夹着 `[2m`、`[31m` 这类终端颜色码。
- 选「中文字体」时，列表不再把英文字体也列进来，每个字体旁那四个「中文字体」也不再千篇一律：现在只列出真正带简体中文的字体（苹方、宋体、楷体、霞鹜文楷这类），旁边用它自己写一句「你好，世界」预览。原来没有中文的字体也会借系统字体把那四个字显示出来，看不出区别。

## 0.18.10 — 2026-10-18

### 新功能

- 用量卡片里能看到 Codex 的全员重置预告了：OpenAI 在 X 上宣布给所有人重置额度时，点开底部用量里的 Codex，会看到「已预告全员重置」和原帖，状态栏的 Codex 旁也会出现「即将重置」；平时显示最近一次全员重置是多久前、48 小时内再次重置的大概可能。数据来自社区网站 LimitReset，它连不上或数据过时时，Codex 改问它的数据源 Codex Resets；每小时问一次，不带账号信息；不想要可以在设置 → 用量额度里关掉。
- 会话分屏：两条会话可以并排看、并排干活。会话右键选「在右侧分屏打开」、⌘ 点击会话，或把会话从侧栏拖到右半边都能进入。前面那一列铺白底、列号高亮，另一列退到底色上，输入框折成一行「回复这一列…」，草稿不会丢，等你批准的请求在哪一列都能直接答。检查器只有一个，跟着当前列，顶上写着是哪一列的。点一列或按 ⌘1 / ⌘2 切换当前列，⌘\ 退出分屏，再按一次按原来的左右找回来。两列都在屏幕上，所以哪一列跑完都不标未读。窗口放不下两列时只显示当前列。只有普通会话能分屏。
- 会话可以自动归档了：设置 → 智能体 → 会话里打开「自动归档不活跃的会话」（默认关闭），再选多久没有活跃（7、14、30、60 或 90 天），超过这么久没有新消息的会话会自动移到归档，随时可以在会话列表的归档里找回。置顶的会话、任务和群聊里的会话不会被归档；Agent 正在工作，或在等你批准、回答问题的，等这一步结束再归档。从归档里取出的会话从取出时重新计时，不会马上又被收回去。

### 改进

- 中文字体可以单独选了：设置 → 外观里，「字体」下面多了「中文字体」，「代码字体」下面多了「代码中文字体」。比如英文用 Inter、中文用霞鹜文楷；终端和代码里的中文也能换掉默认的苹方。字体列表里每个字体旁都用它自己显示「中文字体」四个字，没有中文的一眼就能看出来。群聊页面现在也跟着聊天字体设置走了，原来选「其他」字体时群聊会显示成默认的衬线体。
- 聊天字号、终端字号和终端行高改过之后，旁边会出现 ↺「恢复默认」，点一下回到默认值。
- 终端右侧的滚动条变细了：和应用里其他滚动条一样，是一根 4px 的圆角细条，鼠标移上去略加宽，原来是一整条 14px 宽的灰块。
- 设置 → 技能分成三张卡片：「已安装」（标题带个数）、「推荐」和「从其他仓库安装」，不再挤在一张卡片里只靠小标题区分。推荐里只列还没装的，装好后就移到「已安装」。

### 修复

- 检查器「文件」页里，文件树和文件标签的右键菜单不再有「在侧栏打开」：文件本来就开在这里，点了没有任何作用。在聊天里右键文件名时照旧有这一项。
- 渐变背景下，会话和右侧终端、浏览器之间的空隙从 28px 收窄到 8px，和窗口四周一致；中间那条白色竖条去掉了，拖动的位置不变，鼠标移上去才显示分隔线。原来分隔条被当成了一张卡片，自带白底和外边距。
- 渐变背景下，侧栏、状态栏和左上角品牌区按钮的悬停提示看不清：文字和底色成了同一种颜色。现在恢复正常。

## 0.18.9 — 2026-10-17

### 新功能

- Codex 的重置卡可以直接在 Curia 里用了：点开底部用量里的 Codex，每张重置卡一行，写着它的名称（如「Full reset (Weekly + 5 hr)」）和过期时间，后面有「使用」按钮，用哪张由你选，和 Codex 自己的用量页一样。确认前会写明要清零哪些额度、用掉后不能退回；额度还没用完时也会提醒你，现在用不划算。用完立即刷新用量。请求失败可以重试，同一次使用不会重复扣卡。Claude 的重置卡还是只能在 claude.ai 或 Claude Desktop 里用。

### 改进

- 点开放大的图片可以缩放和旋转了：底部有缩小、放大、向左和向右旋转，中间的百分比点一下回到适应窗口。滚轮或触控板双指捏合会以鼠标所在的位置为中心缩放，放大后可以拖动查看，双击在适应窗口和原始大小之间切换。键盘上 +、- 缩放，0 适应窗口，R 向右旋转，Shift+R 向左旋转。
- 待办里每一项的操作改成图标（交给 Agent、编辑、删除），组标题上的是添加、删除。鼠标移上去时它们出现在原来「需要你」标签的位置，文字不再突然变窄、换行。
- Agent 会主动记待办了：回复里列出上线前要做的、要你去验证或配置的事时，Claude Code、Codex 和 Cursor 都会把它们记进这条会话的「待办」。原来 Agent 基本不知道有这个工具：Claude Code 把它折叠起来，只露出一个 `todo_add` 的名字，看上去像它自己记步骤的清单，其他 Agent 也没人提醒它什么时候该用。现在工具改名为 `user_todo_*`，每个 Agent 启动时也会收到一句什么时候该记的说明。改名之前的旧记录里，这几个工具的调用不再显示成待办卡片。

## 0.18.8 — 2026-10-17

### 改进

- 侧栏「任务」后面不再写「执行中 N · 待验收 N」，只在有任务等你处理时显示一个高亮数字：Agent 在等你批准或回答、在等你回复，或者异常退出了。执行中和只等验收的任务看板里都有，这里不再算。

### 修复

- 0.18.7 说窗口不在前台时循环动画会暂停，其实只停了一部分：输入框和 Agent 图标外圈转动的光环、小蚂蚁都还在动。现在全都会停，小蚂蚁连同它在跑道上的行走一起停，不会腿不动、身子还在滑。
- 点进内置浏览器的网页后，旁边聊天区的动画不再停住。网页拿走键盘焦点时窗口其实还在前台，0.18.7 把这当成了窗口进入后台。
- 浏览器面板旁边的面板用快捷键开关、又没有过渡动画时，网页会跟着挪到新位置，不再留在原处。
- 工具调用运行超过一分钟后，计时器不再偶尔跳过或重复一秒。

## 0.18.7 — 2026-10-17

### 改进

- 两个以上子 Agent 同时在跑时，输入框上方的小蚂蚁换成两只一起抬箱子，一个子 Agent 或没有子 Agent 时仍是一只。
- 小助手的权限模式也可以选「全部放行」了，仍然没有「规划」。小助手面板顶部原来那句「不能跳过批准」一并去掉。
- 输入框的「中断」按钮改成浅灰底、实心方块，不再是一块纯黑：它要好找，但不该比旁边的发送按钮还抢眼。位置、Esc 快捷键都不变。
- 浏览器面板不再空转。原来只要面板开着，它就按屏幕刷新率逐帧测量页面该放的位置，什么都没动也照测，渲染进程、GPU 进程和系统合成器被一直吊着。现在只在尺寸或位置真的变化时测量，静止 400 毫秒后停下；拖分隔条、折叠侧边栏、面板滑入时的跟手程度不变。
- 工具调用的计时器按它显示的精度走：一分钟内仍是十分之一秒，超过一分钟改成每秒一次，因为那之后本来就只显示到整秒。长时间运行的调用少了九成重绘，看上去没有分别。
- 窗口不在前台时，表示「正在工作」的循环动画——光环、流光、各种转圈——暂停，切回来接着转。进场和退场动画照常，免得有一条消息被冻在半透明上看不见。

## 0.18.6 — 2026-10-16

### 新功能

- 渐变背景（实验）：设置 → 外观 里可以给窗口铺一层取自 Slack 主题的渐变，共七套，默认关闭，和配色分开选。打开后侧边栏、状态栏落在渐变上，右边的内容区变成圆角卡片浮在上面。

### 改进

- App 图标换成低多边形风格的小蚂蚁，背着几块彩色积木。
- 小助手可以选权限模式了：输入框左下角和普通会话一样有权限模式选择，默认「逐项确认」，还可以选「自动接受编辑」，模型支持时也可以选「自动判断」（Codex 是「自动」）；不提供「全部放行」和「规划」。推理强度和模型在同一个菜单里选，所选模型没有推理强度（如 Claude 的 Haiku）时不显示。
- 文件页的搜索替换框换成和应用一致的样式，显示当前是第几个、一共几个匹配；区分大小写、全词匹配、正则表达式是三个开关按钮，Enter / Shift+Enter 跳到下一个 / 上一个，正则写错时提示「无效正则」。

### 修复

- core 重启后，原来停在空闲的会话输入框不再一直显示「Agent 正在处理」、发不出消息。重启时桌面端可能在 core 恢复会话之前就拿到了会话列表，之后 core 恢复了会话却没有通知桌面端，界面就一直停在没有 Agent 的状态。

## 0.18.5 — 2026-10-16

### 改进

- 「定时」和「预约」合成一页：侧栏「定时」打开的页面右上角有「定时 | 预约」切换，「定时」是按周期重复跑的规则，「预约」是只跑一次的任务和会话，会记住上次看的是哪一边。状态栏的预约按钮、各处「管理预约」链接都直接打开「预约」那一边；有预约没能开始时，侧栏「定时」后面也会出现红色的「!」。

### 修复

- 文件页「用其他方式打开」菜单里的应用显示各自的图标。原来所有应用都是同一个灰色占位图：取图标的方法在 macOS 上只按扩展名取，每个 `.app` 拿到的都一样。
- 一轮改了文件时，最后那条回复也有「翻译」了，在「修改了 N 个文件」卡片下面那一行；开了自动翻译时也会自动翻。原来这种回复的复制、时间等操作挪到了卡片下面，翻译按钮漏掉了，回复也不会自动翻译。

## 0.18.4 — 2026-10-16

### 改进

- 「统计」并进了总览：总览标题栏右边多了「现在 | 统计」切换，「统计」里是原来统计页的全部内容（时间范围、刷新都在里面），会记住上次看的是哪一边。侧栏去掉了单独的「统计」入口。连旧版 core 时没有这个切换。
- 一轮进行中，小蚂蚁改在输入框上方的工具栏空白处来回搬包裹，大小和旁边的文字协调；等你回答时停在原地，做完时放下包裹再淡出。原来它画在工作状态行旁，比例和文字对不上，放下的包裹还会留在对话里。
- 侧栏入口改短：「定时任务」改为「定时」，「研发小队」改为「小队」。
- 文件树合并只含一个子文件夹的文件夹，和 VS Code 的紧凑文件夹一样：`java/com/chowbus/menu` 显示成一行，点它整串展开或收起，右键和悬停对应最后一层。还没展开过的文件夹，展开后才会合并。
- 文件页工具栏可以用其他应用打开文件：左边是上次用的应用，点一下直接打开；右边的箭头列出这台电脑上装了的编辑器（VS Code、Cursor、Zed、Sublime Text、JetBrains 各 IDE、Xcode）和终端（终端、iTerm2、Warp、Ghostty），以及默认应用和访达。终端打开文件所在的文件夹。目前只支持 macOS。

### 修复

- 文件页的文件树开关换成侧栏图标，悬停提示随状态写「收起文件树」或「打开文件树」。原来在没打开文件时收起文件树，整个文件页会变成一句提示，开关也一起消失，没法再打开文件树。
- 输入框里上传的图片缩略图统一成正方形，原来会随图片的宽高变成长条或窄条；发出去的消息里的图片仍按原比例显示。

## 0.18.3 — 2026-10-16

### 新功能

- 检查器的「文件」页变成了编辑器：会话或任务只要有项目，就一直显示项目的文件树（可拖宽、可筛选，用 `?` 搜索整个项目），上方是路径，编辑器支持折叠、缩进参考线和撤销。Cmd/Ctrl+S 保存，有没保存的修改时标签上有圆点，切到别的标签或面板也不会丢。磁盘上的文件在你修改期间被改动（比如 Agent 改了它），或者保存时发现冲突，会问你重新加载还是保留（或覆盖），不会悄悄丢掉任何一边。项目以外的文件只读；连旧版 core 时也全部只读。
- 界面里多了几只小蚂蚁，用来表示 Agent 在做什么：子 Agent 卡片上搬包裹、完成时跳一下；聊天的工作状态行里，跑工具时搬东西、思考时走路，等你回答时不出现；一轮做完时放下包裹离开；归档会话时把包裹扔进垃圾桶；小队任务的工作标签上两只一起抬；空的会话页和群聊页上靠着箱子休息。

### 修复

- 用 Claude Code 时，「继续规划」里写的修改意见、拒绝工具调用时写的理由，现在会作为你的消息显示在聊天里。原来这些话只随回复发给了 Claude，聊天里看不到；Codex 和 Cursor 本来就会显示。

## 0.18.2 — 2026-10-16

### 改进

- 检查器的「变更」页：增删行数按绿色 `+N`、红色 `−N` 显示，和聊天里的改动汇总一样；「未提交的改动」（任务里是「改动」）可以像「本次会话的提交」一样点击折叠，默认展开。
- 分支历史的提交列表不再显示 SHA（悬停提示里仍有完整 SHA，也照样能按 SHA 搜索）；提交详情里的 SHA 后面多了复制图标，点击复制完整 SHA，复制后显示对勾。
- 改动的文件按类型着色，和 IDE 的改动列表一样：新增的文件名绿色、修改和重命名的蓝色、删除的红色，目录仍是灰色；检查器、分支提交详情和聊天里的改动汇总都一样。修改的类型字母 `M` 从橙色改为蓝色。
- 分支历史的提交可以右键：复制 SHA、复制提交信息、从这个提交新建分支、打标签（只建在本地）、检出这个提交（分离 HEAD），或与当前分支比较。任务的 worktree 绑着分支，不能检出提交；有未提交的改动时也不能检出。
- 右键菜单和「更多」菜单的每一项前面加了图标：分支和提交、聊天内容和文件、会话和群聊列表、看板卡片，以及任务详情的「更多」菜单。
- 去掉了折叠回合里的「展开每一步」：展开一个做完的回合后，每一步照常各自点开。
- 预约页的列表用 Agent 的图标代替名字，放在说明行开头，悬停显示名字。

### 修复

- 已归档的会话不再出现在总览的「需要我」和「未读」里，也不计入 Dock 图标上的待处理数字。原来一个异常退出后被归档的会话会一直挂在「需要我」里：归档会停掉 Agent、也不能再发消息，这件事永远处理不掉。取消归档后照常显示。
- 聊天工作状态行「处理中…」上的流光更明显了：原来亮光只比底色深一点，几乎看不出在动。
- 设置 · 关于里的项目地址改为 `https://github.com/flyhero/antumi`。

## 0.18.1 — 2026-10-16

### 改进

- 设置里「外观」和「智能体」两页按用途分成几张带小标题的卡片：外观分为颜色、聊天、终端与代码；智能体分为已安装的智能体、运行、会话、访问。聊天组里的设置名去掉了重复的「聊天」二字。

### 修复

- 小助手还没开始对话时，输入框不跟随设置里的「聊天字号」和「聊天字体」，固定是 14px 和系统字体；新会话的草稿页也不跟随「聊天字体」里自选的本机字体。现在聊天页、新会话草稿和小助手都按同一份设置显示。
- 小助手还没开始对话时，发送按钮是一个写着「发送」的普通按钮，和其他输入框的不一样；现在也是右下角的回车图标按钮。

## 0.18.0 — 2026-10-16

### 改进

- 设置里的「智能体表现」并入侧栏的「统计」：「按 Agent 和模型」表格点开一行，可以看到所选时间段里任务的接受、继续修改、重做次数，以及对话回合的失败（含撞额度）、中断次数和每回合耗时中位数。原来那页统计的是全部历史，和统计页按 7 / 30 / 90 天计的数字对不上，现在都按所选时间段算。
- 设置里的说明更短，也不再写死某几个 Agent：用量额度、聊天命令、技能、MCP 等处原来只提 Claude Code 和 Codex，现在按所有 Agent 说明；只有 Claude Code 支持的设置写明「仅 Claude Code 支持」。

## 0.17.0 — 2026-10-15

### 改进

- 计划也能翻译了：Agent 用别的语言写的计划，聊天里的「计划等你确认」卡片和检查器的计划页都有「翻译」，和回复一样用这个 Agent 的小模型，一处翻好两处都显示译文，点「原文」切回；开了自动翻译时，计划出现在视野里就会翻译。复制和下载的仍是原文。
- 终端里引用到对话不用再去顶栏找按钮：用鼠标选中一段文字，松开处就出现「引用到对话」，点一下放进对话的输入框，并提示引用到了哪个会话。顶栏的引用按钮去掉了。
- 侧栏不再显示已归档的会话和群聊，也不再留一行「已归档」：要看时在列表头的选项菜单（滑块图标）里勾「显示已归档（N）」，选择会记住；群聊头部也有了同样的菜单。搜索会话时照样能找到已归档的。群聊为空时不再显示那行说明文字。
- 终端开箱就有颜色：新终端带上 `COLORTERM`、`TERM_PROGRAM`，没设过 `CLICOLOR` 的补上，`ls` 等命令有颜色了。zsh 没配过提示符的，Curia 的终端换成带颜色的提示符（目录、git 分支，上一条失败时 `%` 变红），不改 `~/.zshrc`；设置 · 外观里可以关掉「彩色提示符」。

### 修复

- 聊天记录很长时，切换终端标签要等好几秒才出内容，Agent 输出时界面也更卡：一条防止弹窗时误拖窗口的样式让 Chromium 在每次页面变化时重算整页样式。改成只作用于可拖动区域后，同样的页面里切换终端从 4–7 秒降到约 0.1 秒。
- Windows 上界面和聊天里的英文显示成了微软雅黑的英文字形：字体顺序改为英文字体在前、中文字体在后。

## 0.16.6 — 2026-10-15

### 改进

- 终端和代码换成内置的 Geist Mono（原来实际显示的是 Menlo），行距更舒展，中文按系统中文字体显示。设置 · 外观里新增「终端行高」和「代码字体」，代码字体可以换成本机装的等宽字体。
- Cursor 发出消息后 30 秒还没回应，聊天里先提示，可以「停止并重试」；60 秒仍没回应才自动停止（原来 30 秒就停）。服务慢的时候不再把本来会回复的一轮停掉。
- 设置 · 智能体去掉两项：「允许『全部放行』」不再需要先打开，Claude Code 和 Codex 的权限模式里一直有「全部放行」，但不会默认选中；「新建任务的默认 Agent」去掉，新建任务和新会话都默认用你最近一次新建任务或会话时选的 Agent。

### 修复

- Cursor 一轮在回应前被停下后，「重新连接并重试」或接着发消息会报 `session/load: Invalid params`：Cursor 没保存过这个会话。现在会改开一个新的 Cursor 会话再发；启动失败时也显示 Cursor 给出的具体原因。

## 0.16.5 — 2026-10-15

### 新功能

- 会话标题可以自动总结：设置里「会话标题命名」默认关闭（沿用首条消息）；开启后由同一 Agent 的轻量模型在首轮完成后总结一次，或每轮完成后更新为最新主题。手动改过的名字始终优先，失败时保留原名，任务等固定标题不受影响。
- 总览里能看到各个会话还剩哪些待办：顶部多一格「待办」（归你的和 Agent 可做的分开计数），左栏一张「待办」卡片按会话分组，归你的排前面，可以直接勾掉，Agent 可做的一项能「交给 Agent」；一组 7 天没动会标出来，已归档会话的待办默认不显示。

### 改进

- 侧栏顶部的页面统一宽度：总览、收件箱、统计、定时任务、研发小队（以及预约）都用同一条居中的内容列，来回切换时内容和标题不再跳动；研发小队的单个小队和编辑表单在列里靠左收窄。收件箱的页头也和其他页一致。
- 设置 · 集成里，插件换成拼图图标，Jira、GitHub 用各自的标志。

### 修复

- 群聊里成员的发言右侧留出与你的头像对称的一列，之前这条规则没有生效。

## 0.16.4 — 2026-10-14

### 新功能

- 小助手：聊天里划词右键「交给小助手」，在检查器用轻量模型单独问或办；选中的内容作为引用带过去，结果可以引用回主会话。普通会话和任务聊天各保留一段小助手对话，重启后仍在，「新对话」清空；写操作逐次批准，等待提示只在检查器里显示。
- 小模型的花费和节省：翻译、提交说明和小助手按 API 标价记下实际花费，并保守估算比交给主模型省了多少，在统计页和小助手里显示；认不出价格的模型只显示用量。
- 收件箱可以先排查：issue 旁多了「会话排查」（原来的「导入」改叫「导入任务」），打开新会话页选 Agent 和项目（记住上次用的），Agent 先读 issue 原文，以只读方式查原因，给出结论和修复方案后停下；确认后批准计划或切换模式，就在这个会话里修。在排查的 issue 标着「排查中」，可以一键回到会话，会话页头也能点回 issue。
- 收件箱从任务看板里搬出来，成为侧栏的独立一项，在总览下面：issue 既可以导入成任务，也可以开会话排查，不再只属于任务。
- 聊天内查找：⌘F 在会话、任务聊天和群聊里搜索，匹配处高亮，回车和方向键逐个跳转，会自动加载更早的记录；折叠的内容和完整工具输出在搜索时临时展开，Esc 关闭搜索而不打断 Agent。
- 群聊的回答要求可以编辑：可以改写或清空共同要求，也可以从「简洁讨论」「方案对比」「深入分析」预设开始；要求作用于每一轮发言和总结。

### 改进

- 总览改成和统计页一样的版式：顶部四个数字格（等我、在跑、接下来、未读）兼作筛选，下面每类一张卡片，宽屏分两栏，左边是要你动手的，右边是只需知道的，行的标题和操作挨在一起；行首是 Agent 头像，等你的事按紧急程度上色，时间写成「3 分钟前」；次要操作悬停才出现，进行中的显示谁在做什么，接下来按天排成时间线。

## 0.16.3 — 2026-10-14

### 新功能

- 总览：侧栏的「需要我处理」换成「总览」，每次启动都先打开它。所有工作按和你的关系分成四组，每件一行；可以直接在行内批准、改预约时间、立即运行或标为已读，筛选和滚动位置在来回切换时保留。
- 小队面板：每个成员一行，显示正在执行什么（当前在跑的命令或 Agent 自己说的进展）和已用时间，等你回答时写着它问了什么，排队时写着下一项工作；点成员打开它的会话。工作每条一行，进行中的在前，已结束的只留最近 3 条，其余收起；点一行展开完整指令、结果和错误，鼠标移上去可以看会话或重试。
- 「谁在工作」统一显示：看板卡片和小队任务的页头用同一个标记——头像叠放、谁在工作（文字流光）或等你回答（黄色），再加正在做的事；页头的标记点开就是检查器里的小队面板。侧栏会话行在 Agent 工作时显示它正在做什么，等你回答时显示它问了什么。
- 划词评论回复：在 Agent 回复里选中文字，旁边出现评论框（和计划里的一样），写下评论回车，这段原文连同评论加进输入框上方的引用，原文留着标记。评论框不抢焦点，选中只为复制时 ⌘C 照常；直接打字就开始评论，Esc 或点别处取消。

### 改进

- 评论框改小：32 高、13px 字，浮在选中文字上方，随内容变宽（240–360），计划和回复一样。
- 评论框打开时右键，评论框关掉，只显示右键菜单。
- 聊天里浏览器操作的动画和居中的浏览器预览对齐，各种窗口宽度下都不再错位。

## 0.16.2 — 2026-10-14

### 新功能

- MCP 服务器：设置 → 任务 → MCP 里维护自己的 MCP 服务器（本地命令或 https 地址），选好交给 Claude、Codex、Cursor 中的哪些，Agent 每次启动时带上，和 Curia 自己的工具一起；不改 `~/.claude.json`、`~/.codex/config.toml`、`~/.cursor/mcp.json`，Agent 自己配的照常加载。令牌等环境变量和请求头只存在本机 Curia 的凭据文件里，界面只显示键名，Agent 的命令行、配置和 Curia 的日志里都不出现。可以测试连接看它有哪些工具、连不上时为什么；可以粘贴 JSON 填写，也可以从 Claude、Codex、Cursor 现有的配置导入。会话里有服务器没连上时会提示一行。
- 知识库可以连普通的 Markdown 文件夹，不一定要用 Obsidian：设置 → 集成 → 知识库 里选格式；已有的库保持 Obsidian 模式，切换格式不改读写权限，Obsidian 的技能只在 Obsidian 模式下加载。

### 改进

- 聊天里的浏览器操作（包括第三方 MCP 服务器驱动的浏览器）按动作分组显示，每种动作有自己的图标，进行中、完成、失败、被拒绝、被中断一眼可见，截图仍单独显示；检查器默认给对话留出更多宽度。

### 修复

- Codex 调用 MCP 工具前要你确认时，Curia 以前直接回「不处理」，工具调用就失败了；现在会在聊天里出审批卡：允许一次、本次运行内不再问，或拒绝。

## 0.16.1 — 2026-10-13

### 新功能

- 知识库：设置 → 集成 → 知识库 里选一个 Obsidian 库（列出 Obsidian 认识的库，也可以选任意文件夹），并决定 Agent 能不能写。之后 Claude、Codex、Cursor 每次启动都能读到它，不用把它加成项目；不能改文件的阶段只给只读。回复里的 `obsidian://` 链接直接在 Obsidian 里打开笔记。
- 技能库：设置 → 任务 → 技能 里管理 Agent Skills。从推荐的仓库或任意 https 地址装一次，固定在某个提交，可以先看 README、检查更新、更新或回滚。Claude Code 和 Cursor 每次启动都会带上这些技能；Codex 只读自己的固定目录，暂时带不上。开着知识库、又装了 kepano/obsidian-skills 时，Agent 会带上 obsidian-markdown。

### 改进

- 大屏下的页面宽度统一：拿来读的居中、拿来干活的铺满。聊天、表单页、总览页各一档宽度；设置加宽到 896，统计页改为居中；列表和任务看板铺满窗口，看板每列最宽 400，不再把卡片拉长；展开的新建任务对话框里，正文仍保持阅读宽度。`DESIGN.md` 记下了这条规矩。

## 0.16.0 — 2026-10-13

### 新功能

- 任务来源改成插件：每个来源在独立的 Node 进程里运行，可以单独安装、升级（失败自动回滚）和设置，支持从本地文件夹、ZIP 或 GitHub Release 安装。GitHub 成为第一个内置插件，已有的来源数据保留。
- 会话的待办：检查器新增「待办」标签页，按「一组标题 + 几项」记下回复里要你之后处理的事（上线前要做的、要和人对齐的、要你去验证的），每项标明「需要你」还是「Agent 可做」。可以整组或逐项勾选，做完的组折进「已完成」；可以自己添加、编辑、删除，一项上的「交给 Agent」把它作为引用放进输入框。Agent 通过 Curia MCP 的 `todo_list`、`todo_add`、`todo_check` 读写，待办存在 Curia 里，换轮、重启、移交给别的 Agent 都还在。检查器收起时，按钮上显示未完成的数量。
- 研发小队先和你规划再动手：交给小队的任务，队长先只读地看代码、和你商量出计划和分工，你确认后再带成员按计划执行；规划时的上下文会带进执行阶段。
- 群聊里成员「回答你」的回复下面可以「从回答新建任务」，任务详情带上你的问题和它的回答。
- 群聊每条发言（包括你自己的和总结）鼠标移上去可以复制。

### 改进

- 研发小队页改成卡片网格：每张卡片显示用途、成员（队长在前）和最近更新时间，最后一张是「新建小队」；页头也有「新建小队」主按钮。小队的列表、详情、编辑和新建页都居中显示。
- 侧栏「任务」下不再列出执行中和待验收的任务，任务都在看板里看；入口上的计数和 ＋ 保留。
- 下拉选择统一：选 Agent、模型和推理级别、权限模式、小队成员能力等，在任务启动对话框、交给小队对话框、小队成员编辑、新建任务对话框、看板筛选、快速新建、任务工具栏里都用和聊天输入框一样的选择器；工具栏和行内的选择（计划版本、群聊轮数、Git 项目、合并的父提交、原始数据的阶段）也一样。`DESIGN.md` 写明了什么场合用哪种选择控件。
- 回复的排版：标题、列表、引用、分隔线、表格、行内代码和任务勾选框有了清楚的层次；`> [!NOTE]`、`[!TIP]`、`[!IMPORTANT]`、`[!WARNING]`、`[!CAUTION]` 这类 GitHub 提示块画成对应颜色的提示框。
- 群聊里成员回复的卡片给右侧头像留出宽度，和你自己的消息左右对称。
- 待确认请求的弹窗标题栏用 Agent 图标代替名字。

### 修复

- 全屏时鼠标移到页头不会再把系统标题栏拉下来挡住会话标题；只有碰到屏幕顶边才会出现，和其他应用一样带着菜单栏。
- 待确认请求的卡片弹出后，Curia 不再从 Dock 和「强制退出」里消失。

## 0.15.11 — 2026-10-12

### 新功能

- 手动提交时提交信息可以留空：会话分支菜单的提交表单和检查器 Git 页的 Commit 弹框里，不填信息直接点 Commit 或 Commit & Push，弹框立刻关闭，由这个会话或任务的 Agent 用小模型写好提交信息，在后台接着提交（和推送）；完成后显示提交的标题。写不出来就不提交，并提示原因。会话分支菜单的提交信息框不再预填会话标题。
- 标题是中文的任务，分支名带上英文概括：原来分支名只取标题里的英文和数字，中文标题只剩 `antumi/<任务id>`。现在任务创建、改标题或换 Agent 后，由任务的 Agent 用小模型在后台把标题概括成几个英文单词，比如「修复登录超时」的分支是 `antumi/<任务id>-fix-login-timeout`。开始执行时还没生成好最多等 10 秒，仍没有就只用任务 id。已有的分支不改名。

### 修复

- 同一仓库的其他 worktree 里有 Agent 在工作时，手动提交、推送、拉取都提示「Agent 还在处理上一条消息」。现在只有 Agent 在同一个检出目录（当前分支）里工作、等待批准或启动时才挡。

### 其他

- 删除 ROADMAP.md 和 PRODUCT_REVIEW.md，README 和技术架构文档里不再链接路线图。

## 0.15.10 — 2026-10-12

### 修复

- 群聊有附加项目时，Cursor 成员一直发言失败（「Agent 没能以聊天界面启动」）：Curia 看到 Cursor 的 ACP 不声明附加目录就拒绝启动它。现在 Cursor 用 `--add-dir` 带上每个附加项目启动，照常发言，也能读附加项目里的文件。普通会话里给 Cursor 加附加项目同样受益。
- 群聊成员发言失败时，除了原因，还显示 Agent 自己的报错，不再只有一句笼统的「Agent 没能以聊天界面启动」。
- 群聊加成员表单里，Agent 和模型的下拉菜单被表单挡住，现在显示在表单之上。
- 群聊成员的长回答被限制在 640px 宽的气泡里；现在和会话里 Agent 的回复一样能占满一栏，你自己的消息仍是短气泡。
- 群聊成员不再在发言开头写「## 某某 · 第几轮」这样的标题。
- 在群聊里发消息（尤其 @ 一个要冷启动的成员）后，文字要在输入框里停十几秒才消失：core 等成员的 Agent 启动好才回复。现在消息一发出输入框就清空，成员随后再启动、回答。
- 群聊总结卡片比成员的长回答窄一截，现在和它们一样宽、右边对齐。

### 改进

- 群聊顶部的成员和项目两排改成固定的小字号，不再跟着聊天字号变大，窄窗口里项目一行放得下。
- 输入框里附件图片的删除按钮移到图片右上角，悬停时出现；图片中间的浮层只留放大和复制。

## 0.15.9 — 2026-10-12

### 新功能

- 生成提交信息：会话分支菜单的提交表单和检查器 Git 页的 Commit 弹框里新增「生成提交信息」。由这个会话或任务的 Agent 用小模型，根据仓库的全部改动（diff 和新文件的开头）、项目在 AGENTS.md / CLAUDE.md / CONTRIBUTING.md 里写的提交规范、最近的提交标题写好，填进输入框，看过再提交。不读会话上下文，比在会话里让 Agent 提交便宜得多。

### 改进

- 每个 Agent 做轻量任务用的模型从「翻译」挪到 设置 → 智能体 →「轻量任务用的模型」，翻译和生成提交信息共用；0.15.8 里选过的翻译模型会自动带过来。
- 设置里各项的说明精简了，大多在一两行以内；涉及用量、沙箱和生效时间的提醒都保留。

### 修复

- 给翻译选的模型被 Agent 下线后，翻译会一直失败；现在自动改用它最便宜的模型，设置里会写明「已下线，改用自动：…」。

## 0.15.8 — 2026-10-12

### 新功能

- 取消任务：「更多操作」和右键菜单里新增「取消任务」，未完成的任务都能取消；正在运行的会先停下 Agent，聊天记录和 worktree 都保留。详情里显示「已取消。重新打开」，重新打开后有 worktree 的回到「待验收」，没有的回到「未执行」。看板的「已废弃」开关改名为「已取消」，界面上不再用「废弃」这个词。
- 原地重做：「重做」不再新建任务，而是在同一个任务里从头开始。这次的改动（包括没提交的）另存到分支 `<任务分支>-tryN`，任务分支从当前的起点重新开始，worktree 留在原处，被 Git 忽略的文件（依赖、`.env`）也还在；任务回到「未执行」，id、聊天、依赖关系都不变。下次开始时 Agent 在同一个聊天里重新起步，会被告知重做原因和上次的分支，分隔线写「第 N 次尝试」；详情里显示重做了几次、上次的原因和之前的分支。
- 会话和群聊归档：右键「归档」后从列表里收起，放到列表末尾折叠的「已归档」分组里，会话搜索仍能找到。归档后只读，原来输入框的位置显示「这个会话/群聊已归档，只能查看」和「取消归档」。Agent 正在回答（群聊有成员在发言）时不能归档；归档时会关掉 Agent 进程。
- Agent 读你在 Curia 里的记录：Curia 的 MCP 新增两个只读工具，`history_list` 列出一段时间内的会话、任务和群聊（不管是哪个 Agent 的），`history_read` 读其中一条的内容（不含工具调用的输出，太长时省略中间）。比如定时任务「总结我本周的工作」就能用。Claude Code 调用它们不用逐个确认。默认开启，在 设置 → 智能体 里可以关，从下次启动 Agent 起生效。
- 回复翻译：设置里新增「翻译」，选目标语言（默认简体中文）、是否自动翻译（默认关），以及每个 Agent 翻译用的模型（不选就自动用它最便宜的小模型：Claude Code 用 Haiku，Codex 用 Luna 系列，Cursor 用 Flash 一类）。Agent 的回复不是目标语言时，底部出现「翻译」，翻好后可以点「原文」切回；打开自动翻译后，回复显示到屏幕上时自动翻译。翻译由会话里同一个 Agent 单独跑一次，不带工具、不进会话、不占会话上下文，但会算进它的用量。

### 修复

- 子 Agent 回来后，聊天里多出一行「自动继续，完成 · 1 秒 · ↑ 0 ↓ 0」：那是 Claude Code 自己开、又什么都没做就结束的空回合，现在不再显示。
- 回合底部的运行状态行比上面的工具行偏右 6px，现在对齐了。
- 侧栏的 ＋ 在悬停背景里偏右 2px，现在居中了。

## 0.15.7 — 2026-10-12

### 新功能

- 群聊可以换议题：输入框左下角选「接着聊」或「新议题」。新议题在没有成员发言时才能发出，大家先各自独立作答，之前的讨论只作背景，再按设定的轮数讨论，最后由主持人只总结新议题。轮次从第 1 轮重新数，消息流里有「新议题」卡片分隔；群名没改过时跟着换成新议题。发出后自动回到「接着聊」。
- 用相同成员新建群聊：群聊右上角「同成员新群聊」和侧栏右键菜单都能打开新建页，预填成员、模型、立场、主持人、项目、轮数和匿名设置，只需写新主题；新群的成员从头开始，不带之前的讨论。
- 群聊中途可以加人、请人离开、改项目：成员一栏末尾的「＋ 成员」加一位新成员，它先看到之前的全部发言，从下一轮开始发言；成员旁的 × 让它离开，说过的话保留并标「已离开」（主持人、正在发言的成员不能离开，至少留 2 位）；项目可以增减，第一个项目不变。成员的字母编号（A、B…）不会因为有人离开而变。
- MCP 工具调用显示成「服务 · 工具」：Claude Code 给出了展示用的名字就用它，否则从 `mcp__claude_ai_Atlassian__getJiraIssue` 这样的原名拆成「Atlassian · getJiraIssue」。

### 修复

- 在 Claude Code 里执行 /compact 后，输入框的上下文圆环停在压缩前的占用；现在显示压缩后剩下的量。
- 同一个仓库里只要有会话在运行，这个仓库的所有 worktree 都清理不了，提示「Agent 还在处理上一条消息」；现在只要被清理的 worktree 本身没人在用就能清理。
- 加成员表单里选模型时，整个弹框会被关掉。
- 侧栏群聊的成员图标和文字没有对齐；输入框 Agent 菜单里的图标比名称偏高。

## 0.15.6 — 2026-10-12

### 新功能

- 群聊：让几个 Agent 和模型围绕同一个话题分轮讨论。侧栏新增「群聊」，新建时选话题、项目、2–5 位成员（Agent、模型、名字、立场）、主持人、轮数和是否匿名互评。第一轮所有成员同时作答并排显示，之后每轮只看到别人的新发言；最后一轮结束或大家都不再改变立场时，由主持人总结，总结可以直接转成任务。可以发给所有人，也可以 @ 指定成员；可以暂停、继续、加一轮、提前总结或停止。成员以只读或规划模式参与，不会改代码。

### 改进

- 群聊改成像微信一样的聊天样式：成员在左边，头像加气泡，名字、主持、发言类型和模型在气泡上方；你的消息在右边；轮次等提示居中显示；成员发言时显示「正在思考」；总结做成卡片，可直接从结论新建任务。第 1 轮的独立作答默认按顺序排，可以切换成「并排对比」，选择会被记住。
- 群聊输入框输入 @ 时弹出成员列表，「所有人」在最前，可以按名字筛选、用方向键和 Enter 选择。@所有人 让每位成员都马上回答。
- 新建群聊页的成员列表加了表头（Agent、模型、名字、立场或角度），各行对齐，说明名字那一列就是 @ 它时用的名字。
- 开始任务时立刻进入聊天页：在任务详情里点「开始规划」「直接执行」，或在看板卡片、右键菜单的启动弹框里点开始，都马上切到聊天页并显示「正在启动…」，不再停在原地等拉取代码、准备工作区和启动 Agent。启动失败时回到任务详情并弹出错误。
- 输入框 Agent 菜单里去掉了「它读完移交说明后接着做」等说明文字，只留 logo 和名字；选了别的 Agent 后的提示也不再提移交说明。

## 0.15.5 — 2026-10-12

### 新功能

- 在输入框里移交：输入框下面多了 Agent 选择器，选另一个 Agent 后，模型选择换成它的，发送按钮变成「移交」，写的内容作为补充说明（也可以不写）；选回原来的 Agent 就取消。移交弹框去掉了，任务的移交按钮、会话列表右键、额度用尽卡片等入口都跳到输入框并选好目标。
- 移交后聊天里只显示你写的补充说明，不再显示「请先阅读 Curia 移交文件…」这句话；新 Agent 收到的第一条消息里直接带上你的补充说明。没写补充说明时只显示一行淡色小字。
- Claude Code 可以操作你的 Chrome：Curia 启动 Claude Code 时开启 Claude in Chrome，Agent 能在你已登录的 Chrome 里打开、点击和填写网页。设置里可以关掉，默认开启，从下次启动 Agent 起生效。
- 会话按项目分组时，每组标题右侧有 ＋，点击打开新建会话页并填好这个项目。
- 并行派出的子 Agent 画成一把展开的扇形卡片：主 Agent 在中间，虚线连到每个子 Agent，运行时线在流动、结束变绿或变红，点开一张看它的指令和结果。

### 改进

- 运行状态行的图标跟着 Agent 在做的事变：思考时是大脑，运行工具时是转动的齿轮，写回复时是逐行写出的文字，后台运行时是沙漏，等你回答时是琥珀色圆点。
- 会话列表里，标题下的 Agent 名称换成了它的图标，给项目名留出更多位置。
- 输入框里的 Agent 选择器带上了各 Agent 的 logo，展开的菜单里每一项也有。
- 侧栏搜索框输入内容后右侧有 ✕，一键清空，框保持打开。

### 修复

- 会话按项目分组时按主项目分组，加了其他项目的会话不再单独成组。
- 移交后，之前的回复不再被标成新 Agent 的名字和模型。
- 收起侧栏时，任务看板的标题不再和左上角的 Curia 与侧栏开关重叠。

## 0.15.4 — 2026-10-11

### 新功能

- 任务记住它开始时用的权限模式、模型和推理强度：手动开始时选的会存在任务上，下次开始照用；定时任务也按任务选的模型和推理强度运行，权限仍是无人值守的模式。换 Agent 时清空，重做时继承。
- 在任务详情里直接开始，不再弹启动对话框：「开始」变成分体按钮，菜单里选先规划还是直接执行，以及 Agent 能放开做多少；Agent 旁边的模型按钮选模型和推理强度。看板卡片和右键菜单仍打开对话框，按任务记住的选项预先填好。

### 改进

- 任务详情的标题下面多了一排带文字的按钮，最前面是这个任务现在该做的一步：开始、提交验收、接受或重做，后面是 Agent、移交和预约。头部只留查看用的按钮；状态移到右侧栏第一行，点开说明它的含义并提供手动改状态。

### 修复

- 窗口在后台时，很长的回复不再越积越慢：流式文字改为每帧合并更新一次（后台约每秒一次），切回 Curia 时不再卡住几秒再跳到最终内容。
- 输入框草稿里的图片在切换页面或重新加载窗口后不再丢失，只有图片的草稿也会保留。
- 点会话标题改名时，标题的字号和位置不再跳动。

## 0.15.3 — 2026-10-10

### 新功能

- 离开 Curia 时，Agent 等你允许、回答问题或批准计划，屏幕顶部会弹出一张卡片，直接在上面选：工具审批列出 Agent 给的全部选项，问题带选项说明，计划带预览。卡片不抢正在打字的窗口；几个会话同时在等时可以翻页；答完、点 ✕ 或回到 Curia 窗口就收起。设置 → 通知 里可以关掉，关掉后照旧发系统通知。
- 移交给其他 Agent 时可以选它用的模型和推理强度，不用等它跑完第一轮再改。
- 侧栏的会话分组可以折叠，这台电脑记住各分组方式下的折叠状态；搜索时全部展开。
- 点会话标题直接改名，工具栏里的铅笔去掉了。

### 改进

- 看板每列按状态铺一层浅色底，卡片浮在上面，列标题在卡片滚过时保持不透明。
- 侧栏「任务」下的执行中、待验收任务和会话列表左对齐。
- 收件箱顶部加了回到看板的入口和关闭按钮，Esc 也回到看板。

### 修复

- 聊天里的预览卡片等工具调用结束后再加载，同一轮里刚写出的文件不再显示「找不到」。
- 预览的页面加载时不再把焦点和光标抢进卡片；鼠标第一次移上去之后照常可用。

## 0.15.2 — 2026-10-10

### 改进

- 任务聊天的「移交给其他智能体」从「更多操作」挪到工具栏，挨着 Agent 切换，和普通会话一样；Agent 还在处理时按钮变淡，悬停说明原因。
- 看板最宽 1440px 并居中，宽屏上卡片不再被拉得很长；窗口更窄时照旧铺满。
- 侧栏的会话和任务标题只占一行，放不下以省略号结尾，悬停看完整标题。
- 侧栏「任务」下的执行中、待验收任务最多显示 6 行，再多在里面滚动，不再挤占会话列表。

## 0.15.1 — 2026-10-10

### 新功能

- 在看板「未执行」列的最上面直接写任务：点「＋ 写下一个任务」或在看板上按 N，敲标题回车就建好，输入框留着接着写下一个。项目和 Agent 沿用上一个任务的，标题下面点一下可以改；⇧回车 带着已写的内容打开完整的新建对话框，Esc 或点别处收起，写了一半的标题留着。新建的卡片会闪一下。
- 侧栏「任务」右边加了 ＋，在任何页面都能新建任务。

### 改进

- 看板跟随窗口宽度：各列平分宽度，最窄 240px，再窄就横向滚动；每列各自上下滚动，列标题固定在顶部。
- 侧栏的执行中、待验收任务缩进挂在「任务」下面，不再和「任务」「会话」并列成单独一组。
- 一个任务都没有时，看板照样显示各列。

## 0.15.0 — 2026-10-10

### 新功能

- 任务看板：任务不再列在侧栏里，点侧栏的「任务」打开看板，按 未执行 / 执行中 / 待验收 / 已完成 分列，每列显示数量；「已废弃」默认收起，「已完成」只显示最近 10 个，其余点一下展开。卡片显示 Agent 正在做什么（工作中，或等你确认、回答），并给出当前这一步的操作：开始执行或规划、提交验收、接受、去回答，不能做时说明原因。顶部可以搜索、按项目和 Agent 筛选、排序、打开收件箱、新建任务；打开任务再回来，筛选不变。任务页标题前的「任务」或 Esc 回到看板。
- 侧栏保留「进行中」：执行中和待验收的任务一键切换，等你回答的任务带一个提示点；「任务」入口上显示执行中和待验收的数量。
- 任务里的聊天可以移交给其他 Agent：「更多操作」里的「移交给其他智能体…」，执行中的任务点工具栏的 Agent 切换，或额度用完时的「立即移交」。新 Agent 拿到可见的聊天记录和补充说明，在任务的 worktree 里接着做，之后由它执行这个任务；当前 Agent 还在处理时要等这一轮结束。
- 提交详情列出包含这个提交的本地和远程分支，和 IDEA 的「In 2 branches」一样。

### 改进

- 提交图里一个提交挂了多个分支时，只显示第一个（当前分支优先）和其余的数量，悬停看全部；本地分支、远程分支和标签用图标和颜色区分。
- 聊天页选择额外项目时，勾选在菜单关上后一起生效，Agent 只重启一次，菜单里的项目也不再跳动。
- 「提交验收」的图标换成带勾的剪贴板，不再像下载。
- 侧栏的「看板」改名「统计」，免得和任务看板混淆。

### 修复

- 待验收或已完成的任务换了 Agent 再继续时，新 Agent 会拿到之前的聊天记录，不再从零开始。

## 0.14.4 — 2026-10-10

### 新功能

- 回复、计划和子 Agent 报告里的 Mermaid 代码块画成图：可切换看源码，复制的是源码；回复还在输出时先显示源码，语法有误时退回源码并说明原因。颜色跟随主题和配色。
- 检查器的提交图按分支上色，和 IDEA 一样一条分支一种颜色，取自代码高亮的色组，跟着配色变。
- 提交详情里的提交头加粗显示。

### 改进

- 提交图每行只占自己的宽度，提交说明不再被一段密集的分支线整体推到右边；跨越 20 行以上的连线折叠成两端的箭头，不再占道。
- 整页长截图显示顶部并提示「长截图 · 点击看全图」，不再缩成一条看不清的细条。
- 聊天里的截图和图片滚动到附近才加载，打开截图很多的会话更快。

### 修复

- 中文的 `**标签：**正文` 这类写法正确加粗。
- 内置浏览器的截图在 Claude、Codex 会话里不再重复显示两张，截图结果里也不再带给模型看的图片标记；旧会话重放时同样只显示一张。

## 0.14.3 — 2026-10-09

### 新功能

- 状态栏显示 Cursor 的本月用量：总用量的百分比和重置时间，悬停卡片里另列手选模型（API）的用量，接近上限时状态栏也会显示它。读取方式和 Cursor CLI 的 `/usage` 相同，用的是 CLI 的登录，不需要另外登录；启动 Agent 前的额度提示也会参考它。

## 0.14.2 — 2026-10-09

### 新功能

- 检查器的分支页从只看状态改为完整的 git 分支管理：分支操作、提交历史、差异、分支比较、同步和合并冲突处理；任务和会话共用这个检查器，任务绑定的分支受保护。
- Cursor 的子 Agent 显示为子 Agent 卡片，和 Claude、Codex 一致：标题、指令、进行中提示、用时和调用的工具数；卡片的「结果」是子 Agent 交给主 Agent 的报告，回合中途停止时也保留它已经说的内容。

### 改进

- Cursor 子 Agent 的审批标明「子 Agent 的请求」和原因，卡片里显示完整命令；审批记录里的命令名不再带反引号。

### 修复

- Cursor 子 Agent 运行的命令不再在聊天里显示成一直「执行中」、停止后变「已中断」的卡片。
- Cursor 子 Agent 的联网搜索和抓取网页审批会交给你确认，不再被自动取消。

## 0.14.1 — 2026-10-09

### 新功能

- 任务启动前可以选择 Agent、模型、推理级别和模式，默认规划，也可以直接执行；依赖任务未完成时仅允许规划。Git 项目仍自动使用 worktree，不提供额外开关。

### 改进

- 同一回合的浏览器操作集中到可展开的摘要中，同一标签页只显示最新成功页面的卡片；不同标签页和截图分别保留，历史结果和异常仍可查看。
- 滚动条只显示滑块，不再显示轨道背景。

### 修复

- 错误提示会自动消失，不再必须点击「知道了」；页面打不开时说明具体原因。

## 0.14.0 — 2026-10-09

### 破坏性改动

- 内置浏览器改为在 Curia 应用里运行：标签页由桌面端主进程持有，浏览器面板里直接显示页面本身（原生渲染、铺满面板，不再是截帧画面），关窗口、刷新界面都不影响 Agent 正在用的页面；应用退出时标签页结束，应用没开时 Agent 的浏览器工具会提示先打开应用。不再需要下载 Chromium，设置里的「安装」去掉；早期版本下载到 `~/.antumi/browser/` 的 Chromium 和 profile 在新版 core 第一次启动时自动删除，网站需要重新登录。`PROTOCOL_VERSION` 升到 12，桌面端和 core 需要一起更新；浏览器宿主协议升到 2，`packages/browser-host` 删除。

### 新功能

- 浏览器页面可以固定尺寸：地址栏右侧选「手机 390×844」等预设，或「跟随面板」；Agent 调用 `browser_navigate`、`browser_tabs new` 时可以传 `viewport`，之后一直保持到再改。固定尺寸的页面在面板里等比居中显示。

### 修复

- Agent 在同一个标签页里第二次跳转之后的点击、输入不再被拒绝：Playwright 会给跳转后页面的 ref 加上 `f1` 这样的前缀（如 `f1e12`），之前的校验只认 `e12`。

## 0.13.1 — 2026-10-09

### 新功能

- Cursor 会话可以选择推理级别：Cursor 的会话配置在设置之前不列出推理级别，之前即使模型目录里有也会被拒绝；现在按模型目录里的配置项设置，切到没有推理级别的模型时会清掉之前的选择。

### 改进

- Cursor 会话不再每条消息都重启进程：同一个进程连续处理多轮对话，排队的消息也直接发给它，第二条起不用再等 8–10 秒的启动握手。进程和其他 Agent 一样闲置 30 分钟后结束，下一条消息再恢复同一个会话。一轮 30 秒内没有任何回应时，仍会停下并提示手动重试。
- Cursor 启动更快：先打开会话再读取模型目录；恢复的会话已经是所选的模式、模型和推理级别时不再重复设置；登录状态直接使用环境检查最近的结果，不再每次启动都调用 `cursor-agent about`。
- 项目选择器添加或移除附加项目后保持打开，可以连续选择多个项目。

### 修复

- 额度恢复时间过后，等待额度的卡片不再一直可操作：定时重新检查，已恢复的额度收进会话记录里。

## 0.13.0 — 2026-10-09

### 新功能

- 支持 Cursor CLI 作为 Agent：通过 ACP 运行会话，每个会话都接上 Curia 的 MCP 工具，支持选择模型、权限模式、按计划执行、原生会话恢复和移交。新建会话、任务和环境检查里都能选 Cursor；它的集成做不到无人值守，所以预约运行这类流程不提供 Cursor。
- 检测到装了 Cursor 应用、但没有它的命令行工具时，环境检查提供一键安装：按 core 所在系统选官方的 Bash 或 PowerShell 安装命令，在内置终端里运行，保留输出和结果。安装进行中重启窗口或 core 不会中断，失败可以重试，装完会重新检查版本和登录状态。

### 改进

- 新会话发出第一条消息后立即进入聊天，不再等 Agent 启动完；启动和发送的进度显示在聊天里。启动失败时文字和图片都还在，可以重试，重试和断线重连不会把第一条消息发两遍。旧 core 照旧走原来的流程。

### 修复

- Cursor 一轮没有任何输出时不再卡住：每条消息在新的 ACP 进程里接着原会话运行，没有首个事件就分步停掉进程，并要你手动重试，已经做完的文件操作不会被自动重做。

### 破坏性改动

- `PROTOCOL_VERSION` 升到 11，用于 Cursor Agent，桌面端和 core 需要一起更新。daemon 协议仍是 3。

## 0.12.29 — 2026-10-08

### 新功能

- 聊天里的改动摘要现在可以逐个点击文件，直接在右侧检查器打开对应 diff；会话和任务都支持，并能正确识别 worktree、项目子目录和已删除文件的路径。

### 改进

- 新建会话按 Agent 选择默认权限模式：Claude 在当前模型支持时默认使用 Auto（自动判断），Codex 继续默认使用自动模式；Claude 模型不支持 Auto 时回退到逐项确认。

### 修复

- 打包版现在可以复制用户消息中的图片，不再因为内容安全策略拦截应用内的 `blob:` 图片读取而提示复制失败。
- 从规划模式选择“按计划执行”时，Claude 和 Codex 都会采用所选权限模式，并同步更新聊天输入框；选择“全部放行”不再回退或继续显示旧模式。

## 0.12.28 — 2026-10-08

### 新功能

- 聊天输入框会按会话保存未发送的文字和 `@` 文件引用：切换页面或重启 Curia 后回来仍能继续输入，发送成功后自动清除；新建会话的第一条消息也有独立草稿。
- 聊天里的本机文件可以在右侧检查器只读预览，支持多标签、代码高亮、行号定位、搜索、自动换行、调宽和最大化。右键菜单可以复制选中文字、整条消息、完整工具输出或文件路径，也可以定位文件和用系统默认应用打开。

### 改进

- 设置里的 Agent 检测都放进「智能体」，去掉了单独的「环境」页：Agent 分「已安装 / 可安装 / 暂未支持」三组，已安装的显示版本、登没登录和启用开关，没登录的给出登录命令；没装的 Claude Code / Codex 不再隐藏，变灰并给出安装命令；只有一个「重新检测」按钮；core 找命令用的目录放在页底，可以展开。Git 移到「关于」，没装时给出安装命令。左侧的红色提醒按问题跳到「智能体」或「关于」。
- 左下角不再显示代表正常连接的绿色圆点；只有 core 正在连接或不可用时才显示状态。

### 修复

- 新建任务已有图片时不再重复显示「添加图片」按钮，继续统一从底部回形针、粘贴或拖放添加。
- 「回到最新」按钮悬停或键盘聚焦时使用不透明背景，避免和聊天文字重叠。
- 命令非零退出码只在命令详情中展示，不再误计为工具失败；真正的执行错误、拒绝和中断仍保持失败状态。
- 计划侧边栏保留划词评论的同时，右键可以复制选中的计划文字，并保持选区和评论草稿。

## 0.12.27 — 2026-10-07

### 改进

- 新建任务弹窗的详情改用 Markdown 编辑器：打 `- ` 立刻变成圆点、`- [ ] ` 变成复选框、`## ` 变成小标题，不再是原样的文本框。⌘↵ 直接创建任务；「创建更多」后详情清空、光标回到标题；粘贴图片照旧成为任务附件。
- 任务详情页读起来像文档：标题改成 28px 加粗，详情去掉编辑框的边框和背景，正文和标题左对齐、字号 16px；鼠标悬停时出现很淡的底色，提示这里可以编辑。计划卡片和来源快照仍是卡片。
- Markdown 编辑器在正在编辑的那一行也保持渲染：以前光标所在行会变回原文（圆点变回 `-`、粗体露出 `**`），现在只有光标紧贴标记字符时才露出。标题、段落、列表之间加了留白，列表圆点改成和复选框对齐的实心点。

### 修复

- 在列表最后一个空项上按回车，现在会留一个空行结束列表。以前只删掉 `-`，接着写的一句在 Markdown 里会被当成上一个列表项的一部分，交给 Agent 时也是如此。

## 0.12.26 — 2026-10-07

### 新功能

- Codex 边做边问时可以直接点选项回答：Codex 0.160 会在不停下来的情况下提问（消息带 `delivery: "async"` 和结构化的问题），之前 Curia 只显示它的纯文本版本，几行列表点不了。现在显示成问题卡片，标明「Agent 没停下来等 · 回答会作为消息发给它」；选好后提交，这一轮还在跑就用 `turn/steer` 插进去，已经结束就作为下一条消息发出。按「不回答」或自己另写一条消息，卡片就收起。一轮结束还没回答时，侧栏显示「等你回答」，「需要我处理」里出现这一项。
- 新建会话页选 Claude 时，权限模式里有「自动判断」了：所选模型支持自动模式时才列出（你账号里除 Haiku 外都支持），会以 `--permission-mode auto` 启动。选了它再换成不支持的模型，会退回「逐项确认」。

### 改进

- 回合头部的推理程度去掉「推理」两个字，只显示「高」，悬停显示「推理程度：高」。

- 「原始数据」里连续的流式增量（Claude 的 stream_event、keep_alive，Codex 的 …/delta）合成一行，标 ≋，显示条数、总大小和拼起来的文字开头。点开先看完整的拼接文字（可以复制），下面再列出每一条原始增量，每条仍能单独展开。工具栏上的「流式增量」开关保留，默认仍然隐藏，打开后按这种合并的方式显示；搜索仍然逐条匹配。
- 定时任务开出来的会话里不再有预约入口：输入框旁的时钟按钮和计划卡片上的「预约批准」都去掉了。这类会话不进会话列表，后续回合跑完也不会亮未读或提醒，在这里预约的运行做完了没人看得到；想再跑一次，改定时任务本身的时间规则。已经排好的预约照常运行。

## 0.12.25 — 2026-10-07

### 新功能

- 「设置 → 调试」：打开「记录和 Agent 之间的原始数据」后，Curia 把和聊天 Agent 之间收发的每一行原样记下来，包括聊天记录里不保存的流式增量、keep_alive、不是 JSON 的输出、完整的 stderr、启动命令和退出码。会话和任务的检查器里多出「原始数据」标签：按时间列出每一行（→ 发给 Agent，← Agent 输出，! stderr），可以搜索、展开看排好版的 JSON、复制、在文件管理器里找到原文件，正在运行时新行会实时出现。数据存在 `~/.antumi/sessions/<会话>/wire/`，每段最多 50 MB，7 天后自动删除，设置里能看到占了多少，也可以全部删除。默认关闭。

## 0.12.24 — 2026-10-07

### 新功能

- 在「设置 → 智能体 → 已安装」中发现更多本机 Agent，包括 Cursor、Windsurf、Kiro、Gemini CLI、OpenCode、Aider、GitHub Copilot CLI、Goose 和 Amp。识别到的 CLI 会验证版本响应，macOS 应用也会单独列出；尚未接入聊天的 Agent 会标为「暂未支持」。检测结果每 5 分钟自动更新，也可以手动刷新。
- 可以设置同时运行的 Agent 总数与每款 Agent 的数量上限，默认分别为 20 和 6。手动启动达到上限时提示等待；预约任务会留在队列中，空出额度后再执行，不计作失败重试。等待批准的 Agent 也占用额度。

### 改进

- 回合头部的模型名改用和 Agent 名、时间相同的字体：原来用等宽字体，同样 12px 看着大一号。模型后面加上推理程度（「推理 高」），Claude 没选过推理程度时不显示。

## 0.12.23 — 2026-10-06

### 新功能

- 在「需要我处理」里直接批准：Agent 等你允许一条命令或一次工具调用时，这一行会显示要跑的命令（或路径），右边有「允许」和「拒绝」，不用再点进聊天。「允许」只放行这一次，不记规则；一个会话同时有几项在等时显示「还有 N 项」，处理完一项接着显示下一项。计划、提问和没有「允许一次」的请求仍然点「去处理」进聊天。会话摘要多了可选字段 `chat.request`。

### 改进

- 「以后不再问」改记短规则：Claude 和 Codex 都由 Curia 自己算出命令开头（`git commit`、`npm run dev`、`ls`），Claude 写成 `Bash(git commit *)`，Codex 写成同样短的 execpolicy 规则，卡片上写明「以 git commit 开头的命令不再问」。`rm`、`sudo`、`curl`、带内联脚本的解释器（`node -e`、`python3 -c`）、`git push` / `reset` 这类改历史或发布的子命令、重定向写文件的命令，以及包含这些的组合命令，一律不给记，每次都问。
- 手动新建任务的弹窗更紧凑：标题和详情是主体，项目、Agent、依赖和图片收进下面一行工具栏，去掉了多余的「未执行」状态标签。

### 修复

- 卡片头部的命令名取错：`node --input-type=module -e 'import …'` 这类命令头部显示成「命令 'import」，现在显示运行它的程序（node、python3）。

## 0.12.22 — 2026-10-06

### 新功能

- Codex 运行中也能 ⌘Enter 立即插入：消息用 Codex 的 `turn/steer` 插进正在进行的这一轮，Codex 收下后才显示为你发的消息。这一轮恰好结束、或者是代码评审 / 压缩上下文这类不接受插入的回合时，消息自动排到回合结束后发送，并说明原因。
- 升级应用时自动换掉旧的 daemon：打开新版 Curia 时，如果 daemon 是旧版本、而且没有在跑的 Agent 或终端，就让它退出、换成安装包里的新 daemon，core 自动重新连上；还有东西在跑就先不动，下次打开再问。这次之前的 daemon 不认识这个请求，第一次升级仍要重启一次电脑。daemon 协议多了 `info` 和 `retire`。

### 改进

- 新建会话页选了别的分支时，提示收进分支按钮：显示「当前分支 → 目标分支」，完整说明放在悬停提示里；有未提交的改动切不过去时按钮变成警示色。

### 修复

- Codex 的 fork 会话失控：启动时不停地重复请求 fork 线程，几分钟内建出几千个 Codex 线程；回合结束的通知被当成子 Agent 的，界面一直「处理中」，中断和 Esc 都没用。现在只请求一次，而且会话始终用第一个打开的线程。

## 0.12.21 — 2026-10-06

### 新功能

- 新建会话时可以选分支：选好主项目后，旁边多了分支按钮（只列本地分支），和「新 worktree」联动。勾选 worktree 时它是起点，新分支从选的分支拉出，项目目录不动；不勾选时选别的分支，发送时先把项目目录切过去，有未提交的改动或分支在别的 worktree 里检出就切不过去，会话也不会建出来。页面会写明切换会做什么、还有哪些会话在用这个目录。需要新的 core：`conversations.create` 多了可选的 `branch`，新增 `projects.branches` 和 core 特性 `conversation-start-branch`；旧 core 上没有这个按钮。

### 改进

- fork 图标换成「一条线分出两个箭头」：回复底部 14px 的大小下，原来的三个圆点加连线糊成一团。
- 新建会话页和定时任务编辑页去掉了「不选项目时，用 Curia 的工作目录」这句提示。
- 用 @ 选的文件或项目在输入框里显示成短名，用强调色标出，不再是一长串路径；发出去的内容和以前一样是完整引用。光标会跳过它，Backspace 或 Delete 整个删掉，撤销能找回来。

## 0.12.20 — 2026-10-05

### 新功能

- 新建会话时，选了项目后可以勾选「新 worktree」：每个项目从当前提交拉一个 `antumi/<会话 id>` 分支和 worktree，会话在里面干活，不碰你自己的目录；不勾选还是直接在项目目录里改。会话的 worktree 出现在 Worktree 管理页，会话删除后才能清理。
- 回复里的 shell 代码块旁边多了运行按钮：在会话自己的终端标签里运行（第一次在会话目录打开，之后复用）。单行直接运行，多行只粘贴，等你按回车。
- 权限确认卡写清楚每个选项放行什么、记在哪里：比如「允许，本项目以后 Bash(git fetch *) 不再问」，下面注明写进 `.claude/settings.local.json`；只在这次运行内有效的也会写明。Codex 提供的「以后以 … 开头的命令不再问」和网络放行也能选了。没有能记住的规则时会提示同类调用还会再问，回答后的记录也会写明记住了什么。

### 改进

- 发出消息后，Agent 的头像马上出现在消息下面，消息沿一条虚线交给它，不再只剩一行「工作中」。
- Claude 在后台运行的命令一直显示为运行中，结束后才收起；之后 Agent 自己继续的那一轮会写明原因：后台命令结束后继续，或子 Agent 回来后继续。
- Agent 读取的图片默认折叠，点开才加载，不再和它随后给你的预览重复出现。

### 修复

- 引用按钮悬停时变成半透明，底下的文字透了出来。
- 用旧版界面回答 Codex 的确认时，「本会话都允许」可能发出 Codex 没提供的选项。

## 0.12.19 — 2026-10-05

### 新功能

- 会话里可以分开提交和推送了：分支弹窗里的「提交」打开一个多行提交信息的对话框，有「提交」和「提交并推送」（⌘Enter）；「推送」单独一个按钮。切换分支、新建分支、提交都改成弹窗里各自的对话框，写清作用在哪个项目哪个分支，输入框自动聚焦，Escape 只关对话框。
- 终端、浏览器、端口三个面板按同一条规则叠放：最多两个，先开的在上；再开第三个时收起最上面那个，最大化的面板会先让出来。已经开着的面板留在原处，端口页面会在它来自的端口面板下面打开。

### 改进

- 在你自己的消息上 fork，新会话不再自动把那条消息发出去，而是把它放进输入框（图片和引用也在），改好了再发。
- 界面上的 agent 统一写成「Agent」和「子 Agent」，不再有小写夹在中文里。

## 0.12.18 — 2026-10-05

### 改进

- 端口面板头部只留「端口」标题、数量、最大化和关闭：去掉了像标签页一样的「终端」「浏览器」，它们和每行同名按钮的意思不同，切换终端和浏览器用底部状态栏的开关。
- 端口面板的范围（全部任务与会话 / 当前任务或会话）改成和输入框下方一样的选择器，不再用原生下拉框。

### 修复

- Codex 的计划点「不执行，先停下」没反应：Codex 的计划在一轮结束后才等你确认，停下却去中断已经结束的一轮，提示「现在没有进行中的回合」，卡片还在。现在没有进行中的一轮时，停下直接把计划标为「没有执行」，记在日志里，重开也一样。
- 很久以前的计划卡又冒出来：Agent 在 core 不在时被关掉（比如退出或升级应用），日志里没有退出记录，那一段里等你确认的计划和提问每次重建都显示为等待中，换了新一段后又占住输入框，而且点什么都没用。现在已结束那一段里还开着的确认和提问显示为已取消。
- 新建任务等弹框里的菜单被弹框盖住：菜单改放在弹框里面。聊天进行中那行状态的扫光颜色改淡。

## 0.12.17 — 2026-10-05

### 新功能

- 会话里的每条消息都能 fork：你的消息和 Agent 回复底部那排操作最右边多了一个 fork 图标。点 Agent 回复上的，新开一个会话，内容到这一轮为止；点你自己消息上的，新会话到这条消息之前为止，并把这条消息重新发出去让 Agent 重答，相当于「改一句重来」。Agent 自己的会话也在同一处 fork（Claude 用 `--resume-session-at --fork-session`，Codex 用 `thread/fork`），所以它记得的和你看到的一致。新会话同 Agent、同项目，标题带「· 分支」，标题栏有回到原会话的链接；原会话不受影响。任务里的聊天不提供 fork。
- 开发服务器端口面板：并行跑的任务常留下没人认领的开发服务器。现在从 daemon 的会话里发现正在监听的端口，按任务、会话或终端分组列在一个面板里，可以在浏览器里打开或在终端里查看，停止前先核对进程身份；项目可以给端口起名。

### 改进

- 左侧栏各区块的标题用正文色，图标和数字变淡，图标和文字之间留宽一点，标题更容易一眼看到。

## 0.12.16 — 2026-10-05

### 新功能

- 定时任务页分「我的」和「模板」两个标签。模板有八条：每日代码审查、测试健康检查、PR 待办摘要、依赖更新检查、仓库巡检、发布说明草稿、文档同步检查、周报，和你的规则用同一种列表行；点「用这个」打开预填好标题、指令和时间的新建弹窗，改成自己要的样子再创建。指令里都写明了只读、不要改文件。还没有规则时先落在「模板」。

### 改进

- 定时任务有了自己的页面，从左侧栏「定时任务」入口进；预约页改回只管预约，定时任务等待开始的那次运行不再出现在预约队列和状态栏计数里，而是显示在规则那一行上。
- 新建定时任务的弹窗紧凑了：Agent、模型、项目和图片都收进指令输入框下面那一行，像聊天输入框一样，整个弹窗不用滚动。

## 0.12.15 — 2026-10-04

### 新功能

- 定时任务：按时间重复运行的规则，每天、工作日、每周、每小时或只在手动时，到点新开一个会话，把指令发给 Agent 无人值守地做完。Agent 可以固定，也可以选「自动」，到点时用有额度的那个。在「预约与定时任务」页新建和管理，每条规则下面是它的运行历史，做完的运行带未读标记，点开看结果；定时任务开的会话不进左侧会话列表；左侧栏顶部「看板」下面多一个「定时任务」入口，显示没看过的运行数。
- 定时任务错过的时间（电脑睡着、Curia 没开）醒来后只补最近一次；上一次运行还没结束时，这一次跳过并记录原因。运行撞到额度等额度恢复后续上，Agent 退出后没留下结果也会标成中断。删除规则时它开过的会话回到普通会话列表。

### 改进

- 预约页改名「预约与定时任务」。daemon 还没连上时的预约启动失败改为稍后重试，不再直接记为失败。
- 左侧栏的「任务」和「会话」标题与上方入口使用一致的字号和字重，去掉两个列表之间的分隔线。
- 工具调用行的图标向右做 1px 光学校正，与回复正文视觉对齐。

## 0.12.14 — 2026-10-04

### 新功能

- 「需要我处理」：左侧栏看板上方的固定入口，把等待确认或回答、异常退出、待验收和等你回复的任务与聊天汇总到一页。任务及其聊天合并为一行，保留多个原因，按优先级和更新时间排列；点击进入原有聊天 dock 或变更检查器处理，查看不会清除事项。普通未读回复和会自动恢复的额度等待不计入。
- 支持新版 core 的完整任务聊天摘要；旧 core 提示详情不完整。摘要加载失败可以重试，断连时保留最近收到的事项并标明尚未更新。

### 改进

- 左侧栏的任务和会话标题增加各自的图标；展开与收起的箭头只旋转自身，标题图标保持不动。

## 0.12.13 — 2026-10-04

### 改进

- 左侧栏可以拖宽或拖窄：拖它的右边缘，最窄 240、最宽 480 像素，也不会超过窗口宽度的 40%，免得小窗口里右边没地方。宽度记在这台电脑上，双击边缘恢复默认的 320；聚焦边缘后左右方向键每次调 16 像素。之前固定 320。

## 0.12.12 — 2026-10-04

### 改进

- 「看板」入口挪到左侧栏最上方，在任务和会话两个列表之上；之前在任务列表里，任务收起或搜索时就看不到了。
- 还在等别的任务的任务，状态圆环右上角缺一块，缺口里有个琥珀色小徽标，取代任务行里「等待 N 个任务」那行字；等几个任务写在图标的悬停提示里。任务详情、聊天页标题栏和依赖小卡片上的图标也一样。等的任务都完成后，缺口自己合上。
- 状态在眼前变了的图标会动一下：新图标从小长到原大，完成的勾一笔画出来。打开列表时已经是那个状态的图标不动；系统设了减少动态效果时都不动。

## 0.12.11 — 2026-10-04

### 新功能

- 看板：任务列表顶部的「看板」入口打开一页用量统计。最上面一行是任务运行、接受率、耗时中位、token 合计、对话回合和失败/中断，带和前一段时间相比的涨跌与小折线；下面是每日趋势（token 或次数，任务和对话叠在一起，可选 7/30/90 天）、过去一年的活跃热力图、按 Agent 和模型的明细（含 token 占比），以及任务现在的状态分布。日期按这台电脑的时区算；接受率在判定少于 5 次时不算。需要新版 core，旧 core 不显示入口。

### 修复

- 运行中的齿轮图标（Curia 自己的 MCP 工具和不认识的工具）现在一格一格地转：每 0.4 秒咬合着转过一个齿。之前是 3.2 秒匀速转一圈，八个齿又一样，看着像没动。
- 发送消息的接力动效看得见了：消息从输入框飞到列表的一段放慢到 0.76 秒、起点更实、路径带一点弧线，落位时真消息淡入而不是瞬切；接力的小圆点飞得更久、更亮，并且会等 Agent 的回合头像出现再飞（之前常因为头像还没出现而直接省掉）。只有滚动和窗口尺寸变化会打断它，触控板碰一下或按个键不再取消。
- 回合开始时「处理中」那一行会跟着滚进视野：之前列表钉在底部时它出现在可视区下沿之外一点，接力的小圆点也因此找不到目标。

## 0.12.10 — 2026-10-04

### 新功能

- 五套配色可选：设置 → 外观 → 配色里有赤陶（默认）、靛蓝（取自 Linear）、极夜（取自 Nord）、宣纸（Notion 和阅读器的暖纸色）、猫爪（Catppuccin）。每套都有浅色和深色两面，跟着主题切换；色卡左浅右深。终端面板的颜色跟着配色走。

## 0.12.9 — 2026-10-04

### 新功能

- 工具调用的输入有了颜色：展开一条命令，命令名、参数、字符串、变量、管道和注释按代码主题分色，JSON 参数和方案的 markdown 也高亮；输出仍是纯文本。请求确认运行命令的卡片同样着色。
- 读文件的图标换成一本翻开的书：读取进行中时右页一页页翻过书脊，读完合上不动。
- 聊天页在 Agent 工作时更有生气：回合头像外有一圈转动的光，等你回答时换成静止的提醒色；输入框边框上有一道绕圈跑的光；正在写的回复末尾的光标用主题色呼吸；思考过程旁边的竖线在流动，并且跟着新写的字滚到底。
- 完成的时刻看得见：一组工具调用展开后，左侧的线按完成数从上往下填成绿色；在你眼前完成的调用、编辑、子 Agent 行上扫过一道绿光，图标也短暂变绿；子 Agent 回来时的勾是画出来的。几个子 Agent 同时在跑时，每一行顶部各有一道相位不同的流光。
- 小动作：新到的消息和回合从下方浮现（已有的历史不会动）；运行栏里的 token 计数每次变化都轻轻跳一下；发送和中断按钮互相切换时有一个转动的过渡；待办进度环每完成一步跳一拍，全部完成时跳得更大一些。系统设了减少动态效果时这些都静止，只保留颜色。

## 0.12.8 — 2026-10-04

### 改进

- 终端和浏览器栏打开时默认占窗口宽度的三分之一（之前是 42%，和检查器一样），旁边的聊天不再被挤窄；仍可拖动调宽。检查器不变。

### 修复

- 标题栏收起侧边栏的按钮点不动：按下去拖动了窗口，没有收起侧边栏。现在按钮能点，产品名仍可拖动窗口。
- 弹框不再被旁边的栏挡住：所有弹框改在最顶层显示，比如输入框的「预约发送」之前会被右侧终端栏盖住一半。弹框仍开在按钮旁边，下方放不下就往上开，变高时不超出窗口，页面滚动时跟着按钮走。「预约发送」改成和时钟按钮右对齐，尽量开在聊天区里。
- 工具调用行和回复底部的复制按钮与正文左对齐：之前图标各缩进了约 6px，看起来正文反而没对齐。

## 0.12.7 — 2026-10-04

### 新功能

- 预约发送可以带图片：输入框里贴了图也能预约，到点后图片和文字一起发给 Agent。预约列表里写明附了几张图。需要新的 core：预约目标多了可选的 `images`，新增 core 特性 `schedule-images`；旧 core 上时钟按钮会提示不能预约带图片的消息。
- 在预约弹框里直接写指令：点时钟后弹框里有一个输入框，带上输入框里已有的文字，可以接着改；留空就按定下的计划开始实现。附带的图片和引用以小标签列在下面。
- 标题栏有了产品名和收起侧边栏的按钮：红绿灯旁边显示 Curia，旁边的按钮（或 ⌘B）收起、展开左侧栏，会记住。收起后会话和任务的标题往右让开，中间用一道竖线隔开。
- 聊天里每个工具调用前有了图标：读文件、编辑、运行命令、搜索、浏览器、图片、子 Agent、待办各有各的图标，Claude Code、Codex 和 Curia 自己的 MCP 工具都认得，不认识的工具显示齿轮。运行中的图标会轻轻动，失败或被拒绝的变红。
- 发送消息时有一段过渡：消息从输入框移到列表里它的位置，再由一个小圆点交给下面 Agent 的回合。滚动、点击或系统设了减少动态效果时不播放。

### 改进

- 终端面板和检查器互斥：打开一个，另一个自动收起，右侧不再挤着两栏。

## 0.12.6 — 2026-10-04

### 修复

- 预约弹框不再超出窗口：切到「指定时间」后多出时间输入框，弹框变高，之前会冲出窗口底部；现在尺寸一变就重新定位，下方放不下就移到上方。
- 预约弹框的文字精简了：怎么运行只剩一行（以哪种权限无人值守运行 · 在设置里改），额度不够会等、同一个 Agent 依次运行、电脑睡着时不运行这些规则放进旁边 ⓘ 的提示里；计划、预约发送、任务各自的说明都缩成一句。

## 0.12.5 — 2026-10-04

### 新功能

- Agent 有了自己的终端：Curia 的 MCP 多了 `terminal_run`、`terminal_read`、`terminal_stop`。Agent 要跑开发服务器、watch 这类一直运行的进程时，会在终端面板里为这条会话开一个标签，用你的登录 shell 运行，你能实时看到输出，也能随时停掉；一次性的命令仍用 Agent 自己的工具。标签上有 Agent 的图标和命令，鼠标悬停显示属于哪个会话；命令结束后标签留着，标出成功或失败的退出码，关掉标签才消失。聊天里「在终端运行」单独成卡，有「在终端面板里看」。权限上，Claude Code 每次运行会按你设的权限模式自己确认，读输出和停止不用问；Codex 不确认 MCP 工具，由 Curia 在对话里问你：运行这一次、本会话都允许，或拒绝。Agent 只能读、停自己会话开的终端。新增 RPC `terminals.run`、`terminals.read`、`terminals.stop` 和 core 特性 `agent-terminals`，终端多了所属会话、命令和退出码，旧 core 上没有这些工具。
- 终端内容引用到对话：在终端里选中一段文字，点终端栏的「引用到对话」，它就作为引用放进输入框，和引用回复一样可以写一句说明。终端是 Agent 开的就进它那条会话，否则进你正在看的会话或任务聊天。

### 修复

- 计划确认卡片上「预约批准」的弹框不再被卡片边缘挡住：改成相对整个窗口定位，下方放不下时往上开，右边缘对齐链接；正文也不再跟着标题加粗。链接去掉了省略号。

## 0.12.4 — 2026-10-03

### 新功能

- 计划执行时可以选权限：计划确认卡片里两个「按计划执行」合并成一个，执行按钮旁边的箭头列出可选的权限，每项带一句说明：自动模式（安全的操作直接执行，有风险的才问你）、自动接受编辑、逐项确认，以及在设置里允许了才出现的全部放行。默认自动模式，模型不支持时退回自动接受编辑；选过的会记住。执行后计划的状态写明用了哪种权限，比如「按计划执行，自动模式」。需要新的 core：`conversations.respond` 多了可选的 `mode`，新增 core 特性 `plan-modes`；旧 core 上仍是原来的两个选项。
- 计划可以先停下：确认卡片多了「不执行，先停下」，也可以按 Esc。这一轮就此结束，Agent 不执行、也不重新规划，等你的下一句话。之前计划卡片替换了输入框，中断按钮和 Esc 也跟着没了，只能执行或继续规划。没回答就结束的计划现在显示「没有执行」，不再是「已取消」。

### 改进

- 右侧检查器正显示着这份计划时，下方确认卡片不再重复一份截短的计划，只留选项；检查器关着或在看别的标签、别的版本时，预览照旧。
- 计划确认卡片标题行里的「预约批准…」和「在检查器里看完整计划」改成小号常规字体，「预约批准…」靠右。

## 0.12.3 — 2026-10-03

### 新功能

- 引用回复里的一段话：在 Agent 的回复里选中文字，上方出现「引用」，点一下这段话就作为卡片放到输入框上方，卡片里可以写一句对这段的说明，可以连着引用好几段，每段都能单独删掉。发出去后，消息里引用排在正文前面，点引用会跳回原来那条回复。Agent 收到的是普通 Markdown 引用，core 和协议不用改。排队的消息、「你发过的消息」列表和复制都只显示正文和「引用 N 段」；编辑排队的消息会把引用放回卡片；斜杠命令不带引用。
- 在计划上划词评论：检查器的「计划」里选中一段文字，弹出一个输入框，写评论后回车或点右侧图标保存，可以评论好几处，评论过的段落会高亮。计划等你确认时，评论显示在下方的确认卡片里，并自动选上「继续规划」，提交后每段原文和评论一起交还给 Agent 接着改计划（Claude 这里最多收 2000 字，过长的段落会截短）；计划已经处理过的话，评论像普通引用一样放在输入框里。确认卡片很高时，底部的提交按钮固定在卡片底部，不会被挤出窗口。
- 设置 → 智能体 列出这台电脑上检测到的 Agent：版本号、安装位置，没登录的会标出来，可以重新检测。检测到的默认都启用，可以单独禁用：禁用后新建任务和会话、默认 Agent、移交、额度用完时的推荐里都不再出现它，已有的任务和会话照常运行。最后一个启用的不能禁用；禁用的正好是默认 Agent 时，默认改回「最近用过的」。
- 聊天字体可以选这台电脑装的任意字体：设置 →「聊天字体」多了「其他」，点开列出本机所有字体，每个用它自己的字形显示，可以搜索，列表里没有的也能直接输入名字。代码仍用等宽字体，所选字体缺的字回落到系统字体。

### 改进

- 聊天字体去掉了随 Curia 打包的 Geist，安装包里也不再带这两个字体文件。之前选了 Geist 的自动回到「系统」；本机装了 Geist 的话，可以在「其他」里选它。

## 0.12.2 — 2026-10-03

### 新功能

- 聊天输入框里输入 @ 引用文件：弹出这条会话项目里的文件和文件夹，以及最近用过的项目，打几个字就能筛选，Tab 进入文件夹继续选。选中后 Claude Code 收到 `@路径`，会把文件内容一起读进去；Codex 没有文件引用，收到的是路径本身；项目只插入它的路径。紧跟在中文后面输入 @ 也能弹出菜单，插入时会自动在前面补一个空格。
- `show_preview` 能展示图片了：除了 HTML 和 SVG，Agent 现在也可以把 PNG、JPEG、GIF、WebP 文件直接展示在对话里，比如它截的图或画好的图表。图片按卡片宽度显示，点开放大；文件被删了会说「图片不在了」，改了点「重新加载」看新的。工具说明里也告诉 Agent：要给你看截图就用它，不要只在回复里写路径。
- Agent 用 `show_preview` 展示的网页和 SVG，卡片标题栏多了「在浏览器中打开」：在内置浏览器里把它开成这条会话的标签页，打开浏览器面板，页面按完整尺寸运行，Agent 也能用浏览器工具看到、操作这个标签页。同一个文件再点一次，回到已有的标签页并重新加载，不会再开一个。浏览器面板开着、卡片变窄时，标题栏的标题和路径会截短，按钮不再折行。
- 工具结果里的图片在聊天里显示了，不再只剩「[图片]」：Agent 用「读取」看了一张图片文件，卡片下面直接显示那张图，从原文件读，不复制；Codex 用 view_image 看图也一样。第三方 MCP（比如 Playwright）在结果里直接返回的截图，core 收到时存进 `~/.antumi/attachments`（按内容去重），日志里只记一个引用，重启后照样显示。这些卡片不再收进「读取 1 个文件，运行 1 个命令」这样的折叠行里，点图片能放大。从原文件读的图显示的是文件现在的样子：同名文件被重新截图覆盖，旧消息里的图也会跟着变；文件被删了会写「图片不在了」。

### 修复

- 聊天里有些文字没有跟着 设置 →「聊天字号」变：输入框上方的项目名（比如「antumi」）、排队和预约的提示行、预览卡片的标题栏、正在进行的推理、子任务的标签、待办的标题、斜杠命令菜单的说明等。现在它们和旁边的「N 个文件改动」一样按字号缩放，默认字号下看起来不变。
- 排队消息和预约那一行右边的按钮（立刻插入、编辑、删除、管理预约等）一直显示，不用把鼠标移上去才出现。

## 0.12.1 — 2026-10-03

### 新功能

- 聊天输入框的斜杠命令：在输入框开头输入 /，弹出可用命令的列表，边输入边过滤，↑↓ 选择，Enter 选用，Tab 只补全命令名（后面可以接参数），Esc 关闭。列表分两组：
  - 「我的命令」：在新的 设置 → 聊天命令 里自己存的提示词，可以只在某个项目的会话里显示。提示词里的 `$ARGUMENTS` 换成命令名后面输入的内容，没写它时那些内容接在末尾。选用后展开到输入框，改完再发，Claude Code 和 Codex 都能用。直接输入 `/命令名 参数` 再按 Enter 也会展开。新会话页面也能用。
  - Agent 自己的命令：Claude Code 列出它报告的全部命令（内置命令、`.claude/commands` 和技能），原样发给它。Codex 的 app-server 不认斜杠命令，Curia 提供 `/compact`（压缩上下文）、`/review [分支]`（审查未提交的改动，或与给定分支之间的改动）和每个启用的技能（随消息带上这个技能）。
- 新增 RPC `chatCommands.*`、通知 `chatCommands.changed` 和 core 特性 `chat-commands`，旧 core 上没有「我的命令」和这一页设置。stage 的 `state` 多了可选字段 `commands`，旧 core 不报时列表里只有自己的命令。

## 0.12.0 — 2026-10-03

### 改进

- 额度用完后的「自动继续」并入了预约：现在它就是一条 core 自动创建的预约（预约页里标为「续跑」），和你自己预约的一样排队、一样在预约页里管理，可以调整顺序、立即开始、取消。好处有三个：一条会话同时最多一条等待中的运行，不会再出现「额度恢复后自动继续」和「预约」到点各发一条消息；同一个 Agent 的续跑按顺序一个接一个，不再是几条会话在重置那一刻一起续跑、把刚恢复的额度用光；等着续跑时「保持电脑唤醒」也算数。续跑沿用会话原来的权限模式；在它等着的会话上点时钟预约，那条续跑原地变成你的预约（同一条、同一个位置），到点先从中断处继续，再做你写的；反过来，已经预约的会话撞到额度，预约接管它，卡片上显示「将按预约继续」。额度卡片的勾选框和「立即重试」照旧。
- 手动在任务的聊天里继续，也会取消那条会话等着的续跑，和自由会话一样。

### 破坏性改动

- `PROTOCOL_VERSION` 升到 10：预约的目标多了 `resume` 一种，旧桌面端解析不了带它的列表。`schedules.list` 和 `schedules.changed` 改为逐项容错，以后再加种类不用再升。`conversations.setUsageLimitAutoContinue` / `retryUsageLimit` 保留，内部转到预约上。

### 升级说明

- 升级时 core 把还在等额度恢复的续跑搬进预约表（`conversation_usage_limits` 表删除）；关掉了「自动继续」的记录不再保留，对应的卡片收成一行。

## 0.11.1 — 2026-10-03

### 新功能

- 环境检查：core 启动后在自己的 PATH 里找 `git`、`claude`、`codex`，问版本，看 Claude Code 和 Codex 登没登录（只读本机凭据，不访问网络）。找不到 Git、Agent 一个都没装或都没登录时，左侧列表上方有一条红色提醒，点开是新的 设置 → 环境：每个工具的状态、版本、路径，没装或没登录的给出要敲的命令，可以复制；装好后点「重新检查」。页面底部列出 core 找工具用的目录。新建任务、新会话、「默认 Agent」设置和「移交」只提供装了的 Agent；core 还没说之前（或旧 core）照旧两个都列。新增 RPC `system.environment` 和 core 特性 `environment`，旧 core 上设置里没有这一页。
- 系统通知和 Dock 角标：窗口不在前台时，Agent 等你允许或回答、这一轮做完、异常退出，都发一条系统通知，点它回到那条会话或任务。Dock 图标上的数字是等你处理的会话和任务有几个（macOS 和 Linux）。新的 设置 → 通知 可以关掉通知，角标不受影响。
- 预约运行：额度用完、或者想等到夜里再跑时，任务和会话都可以预约。任务工具栏「开始执行」旁边、聊天输入框的发送按钮旁边各有一个时钟按钮，计划卡片上有「预约批准…」。可以选「额度恢复后」，也可以指定「不早于」某个时间（默认今晚 01:00）；到点后还要等这个 Agent 的额度恢复才开始，同一个 Agent 的预约按顺序一个接一个运行，免得刚恢复的额度一下子用完。预约的任务不先规划，按保存的计划或任务详情直接实现；会话到点时有等你批准的计划就批准它，否则发出预约的消息，消息留空就让 Agent 按已定的计划开始实现。Agent 会被告知没人在场、不要停下来等确认。预约以 设置 → 智能体 →「预约运行的权限」选的模式运行：默认「自动接受编辑」（运行命令等其他操作仍会问，没人回答就停在那里），也可以改成「全部放行」。状态栏右下角的「N 个预约」打开预约页：调整顺序、改时间、立即开始、取消，最近 7 天的预约结果也在这里，没能开始的会说原因，并发一条系统通知。手动开始或删掉任务，它的预约自动取消。预约存在 core 里，关掉窗口、重启 core 都不受影响；电脑睡着时不会运行，「保持电脑唤醒」的「Agent 工作时」改为「Agent 工作或有预约时」，等着的预约也会让电脑保持唤醒（合上笔记本仍会睡眠）。新增 RPC `schedules.*`、通知 `schedules.changed` 和 core 特性 `schedules`，旧 core 上没有这些按钮。
- 会话置顶：会话列表里右键选「置顶」，置顶的会话放在列表最上面的「已置顶」分组里，不管选哪种分组方式。置顶不算活动，不会改变「最近活动」排序。任务的会话不能置顶。新增 RPC `conversations.setPinned` 和 core 特性 `conversation-pin`。

## 0.11.0 — 2026-10-03

### 改进

- 聊天里消息的时间，不是今天的会带上日期，比如「10月2日 23:59」；不是今年的再带上年份，比如「2025年12月31日 18:20」。今天的仍然只显示时间。每段对话开头的分隔行本来就有日期，不是今年的也带上年份。
- 内置浏览器的设置（安装状态，以及 Agent 打开页面时是否自动显示浏览器）从 设置 → 智能体 挪到了 设置 → 集成 → 浏览器。浏览器面板里的「去设置安装」也直接打开这里。

### 破坏性改动

- 去掉了命令行客户端：`add / ls / show / edit / move / run / continue / redo / rm / source …` 这些子命令都没有了，任务、会话和任务来源都在桌面端里操作。`packages/cli` 也删掉了，Agent 用的 MCP 服务（预览和浏览器工具）挪进了 core，由 core 启动 Agent 时自动配置；打包的 App 里对应的文件从 `cli.mjs` 换成了 `mcp.mjs`。
- 去掉了 Agent 的终端界面（TUI），会话和任务都只用聊天界面。设置里的「会话和任务的界面」和「执行后切到终端」一起去掉了。任务只剩「开始」：「交给 Agent 执行」、和 Agent 细化任务（细化会话、方案卡片、`propose_task_details` / `read_task_details`）都没有了，规划在开始后的聊天里进行。会话没有「继续」按钮，直接发消息就会接着聊。设置 → 智能体表现 里只统计聊天里的运行，「异常退出」一列去掉了。状态栏的终端面板和常用命令不受影响。`PROTOCOL_VERSION` 升到 9，桌面端和 core 需要一起更新。

### 升级说明

- 升级时 core 会删掉终端界面留下的数据：在终端里执行过的任务和它们的运行统计、只在终端界面里聊过的会话、其他会话里终端阶段记下的消息，以及细化时还没处理的方案。需要留的，升级前先处理好，比如在任务里「替换详情」。这些任务的 worktree 和分支都还在，在 worktree 页面里归到「找不到任务」，可以在那里清理；依赖它们的任务不再等它们。
- 升级前先让终端里还在跑的 Agent 结束，新版不再管它们。也可以升级后重启 daemon（`pnpm dev:daemon`），但这会结束它托管的所有 Agent 和终端。

## 0.10.3 — 2026-10-02

### 新功能

- Claude Code 的聊天回复完后，输入框里用灰字给出下一步的建议，和 Claude Code 自己一样：按 Tab 或 → 填入，直接打字就忽略。建议由 Claude Code 预测，要再发一次简短请求，复用对话缓存，花费很少但计入用量；对话头两轮通常还没有建议。设置 → 智能体 →「回合结束后建议下一步」可以关掉，默认打开，关掉立即生效。Codex 没有这个功能。

### 改进

- 聊天不再装在带边框的白盒子里，直接铺在页面上；消息列表在顶部和底部边缘淡出，只有那一边还有内容时才淡出，所以第一条和最新一条消息总是完整显示。标题到第一条消息的空白也收紧了，会话和任务的聊天都一样，终端界面不变。

## 0.10.2 — 2026-10-02

### 改进

- 用户发送的消息下方显示发送时间，带图片和纯文本的消息都一样；鼠标悬停在时间上可查看完整日期，复制按钮仍在消息下方。

### 修复

- 底部 Agent 用量弹窗可以点击和操作了。点击用量区后弹窗保持打开，可以点击「立即刷新」；点击外部或按 Esc 关闭。

## 0.10.1 — 2026-10-02

### 新功能

- 设置 → 智能体表现 新增「会话」统计：按 Agent 和模型列出聊天界面里自由会话的会话数、回合数、失败和中断的回合（够 5 个回合时带占比）、撞额度的次数、每回合耗时和 token 的中位数，以及 token 合计。会话没有验收，所以只看用量、不算好坏；原来的统计放在「任务」下面，说明里写清楚了只算任务（包括在聊天界面里执行的任务）。升级前的聊天记录也算进来：core 启动后在后台把已结束的会话各读一遍，之后每个回合结束时记一笔。终端里的会话没有回合的数据，不计入。

## 0.10.0 — 2026-10-02

### 新功能

- 回复里的本地图片直接显示：`![](路径)` 和指向图片文件的链接，在消息里显示缩略图（PNG、JPEG、GIF、WebP、SVG），点开放大。网络图片仍不加载，换成一个用浏览器打开的链接。
- 选 Agent 的地方显示它的剩余额度：任务工具栏的 Agent 菜单、新建任务和新建会话、移交对话框里，都会显示最紧的那个窗口，比如「5h 已用 15%」「本周 已用完 · 周五 09:00 重置」，跟随 设置 → 用量额度 里「显示已用还是剩余」的选择。用量额度用完的 Agent 在执行、继续或启动前会先问一句，说明什么时候重置，另一个 Agent 还有额度时建议换它；只是提醒，确认后照常启动。
- 聊天界面里 Agent 运行时，用量额度跟着 Claude Code 和 Codex 自己报告的数字实时更新，不用再等 15 分钟一次的轮询或会话结束。终端里运行的 Agent 仍在退出时刷新。
- 聊天里 Agent 的回合撞到用量上限时，消息流里紧跟在这个回合后面出现一张「会话额度已用完」卡片，写着「将在 20:51 自动继续」：「额度恢复后自动继续」默认勾上，到点后 Curia 替你发一条真实的消息（"I hit my usage limit while you were working, but it has reset now. Please continue from where you left off."）让 Agent 接着做，它和别的消息一样会被搜索、移交和恢复会话保留。卡片上还有「立即重试」，以及另一个 Agent 还有额度时的「立即移交」（只在自由会话里，任务聊天不能移交）。到点前你自己发消息、停止 Agent、移交，或者任务被验收、完成、重做，自动继续都会取消，不会之后突然多出一条。这个计划存在 core 的数据库里，Agent 空闲被释放、关掉窗口、core 重启或电脑睡眠之后都照常执行；电脑醒来后一分钟内补上。续上之后，卡片收成一行「额度已用完 · 已于 20:51 继续」。之前那条重复的失败提示不再显示。
- 记录每次任务运行，在 设置 → 智能体表现 里按 Agent 和模型统计：你判定过的运行里接受、继续修改、重做各占多少，终端运行出错退出几次，从开始到交付的耗时中位数，聊天运行用掉的 token 中位数。判定少于 5 次时不算比率。终端里运行的 Agent 不报告模型和 token，归在「未知模型」。从这一版开始记录，之前的任务不补算：分不清它们是验收通过还是手动标记的完成。

### 改进

- 会话页工具栏去掉了「更多操作」按钮，它里面只有「删除会话」一项。现在在会话列表里右键删除会话。

### 修复

- 回复里指向本机文件的链接能点了：图片在应用里放大，其他文件在访达里显示，不会打开或运行它。之前这类链接点了没有任何反应，比如 Agent 截图后写的 `[效果截图](/private/tmp/xxx.png)`。
- 回复里的 `http://` 链接（比如本地开发服务器）也用浏览器打开，之前只认 `https://`。

## 0.9.0 — 2026-10-02

### 新功能

- 可以让电脑在 Agent 工作时保持唤醒：点状态栏的咖啡杯按钮，或在 设置 → 智能体 →「保持电脑唤醒」里选「始终」「Agent 工作时」或「关闭」，默认关闭。「Agent 工作时」只在至少一个 Agent 正在执行时阻止系统睡眠，Agent 等你输入时照常睡眠；关掉 Curia 窗口不影响。macOS 用 `caffeinate`，Linux 用 `systemd-inhibit`，Windows 用 `SetThreadExecutionState`；core 退出后 90 秒内自动放开。daemon 的通信协议升到 3：升级前还在跑的 Agent 和 shell 留在旧 daemon 里，新版看不到，先等它们结束或停掉再升级。
- 终端栏新增「常用命令」：把不想每次手打、或者容易忘的命令存起来，点一下就打进当前终端。每条可以设成直接执行，或只填到命令行再改；可以对所有终端显示，或只在某个项目（含它的任务 worktree）的终端里显示。支持搜索，回车运行第一条；在终端里选中文字再添加会自动带入。命令存在 core 的数据库里，多个窗口同步；旧版 core 不显示这个按钮。

### 改进

- 连了两个及以上任务来源时，收件箱改成每个来源一个 tab，不再上下叠着排。tab 上显示待处理数，同步失败时多一个红点；会记住上次看的 tab，侧栏收件箱提示同步失败时点进去直接到失败的那个。只连一个来源时和以前一样。
- GitHub 收件箱的筛选条件可以在 设置 → 集成 → GitHub 里改，写法和 GitHub 网页上的搜索一样，例如加上 `org:组织名` 只看工作组织，或者写 `review-requested:@me is:pr is:open` 同步等你 review 的 PR。默认仍是分给你、还开着的 Issues 和 Pull Requests，升级后不用重新设置。
- 聊天界面里 Codex 的「自动」模式允许联网，和 Claude Code 一致。之前沙箱写死不联网，`pnpm install`、打包这类要下载的命令每次都先失败几轮，再申请跳出沙箱；Curia 又不读 `config.toml`，在 Codex 配置里打开网络也没用。「逐项确认」「规划」「只读」仍然不联网。

### 修复

- 排队的消息真正排到了聊天 dock 的最上面。`73ef6fb` 本该把它挪过去，但样式表里早先留下的一个多余的 `}` 让浏览器丢掉了紧跟其后的那条样式，排队的消息其实一直夹在改动芯片那一行和输入框之间。
- GitHub 收件箱同步失败、提示「筛选条件写得不对」。GitHub 现在要求搜索条件写明查 issue 还是 PR，Curia 原来的条件两样都没写；现在没写类型时分别查 issue 和 PR，再按更新时间合并。
- Codex 在聊天里能用 Curia 的浏览器打开页面了。`browser_navigate` 之前标着「访问外部世界」，Codex 每次调用前都要发一个 MCP 审批请求，Curia 不处理这种请求，页面就一直打不开，后面的快照、点击、截图也跟着用不了。站点本来由 Curia 的确认卡把关，现在去掉这个标记，两种 Agent 走同一道闸。
- 聊天里的 Codex 不再先去用 ChatGPT 桌面版的浏览器插件（`cua_repl`）。它和 Curia 的浏览器工具同时出现时，Codex 往往先选那个，被桌面版的安全策略拒绝几次才换过来。Curia 启动 Codex 时把它禁用了，只影响 Curia 里的 Codex，桌面版照常能用。

## 0.8.0 — 2026-10-01

### 新功能

- 集成新增 GitHub 收件箱：使用 Personal access token 登录后，同步分配给当前账号且仍开放的 Issues 和 Pull Requests，可导入为任务、忽略或恢复。GitHub 来源编号采用 `owner/repository#number`，`PROTOCOL_VERSION` 升到 8，桌面端、CLI 和 core 需要一起更新。

### 修复

- GitHub 登录弹窗的外框与内容宽度保持一致，左右留白、关闭按钮、输入框和底部操作重新对齐。

## 0.7.1 — 2026-10-01

### 新功能

- 输入框里粘贴或添加的图片、以及已经发送到消息里的图片都可以直接复制；JPEG、GIF 和 WebP 会转成系统剪贴板兼容的 PNG。

## 0.7.0 — 2026-10-01

### 新功能

- 聊天界面里的 Agent 有了浏览器：Curia 托管一个 Chromium（playwright-core，首次使用时下载到 `~/.antumi/browser`，约 150MB），通过 Curia 的 MCP 服务器给 Claude Code 和 Codex 一组 `browser_*` 工具——打开页面、读无障碍树快照并按 ref 点击输入、截图、读控制台。截图显示在对话的卡片里，字节不进聊天记录。标签页按会话隔离，登录态全局共享；本地开发地址直接打开，其他站点第一次访问时在对话里弹确认卡（允许一次 / 本会话允许 / 拒绝）。状态栏多了浏览器按钮（Ctrl+Shift+`），打开和终端共享右侧工具区，两者同时打开时浏览器在上、终端在下：列出所有会话的标签页，也能开你自己的标签页；选中的标签页显示实时画面（CDP screencast），可以直接在里面点击、输入、改地址，你操作时 agent 的调用会被挡住，点「交还给 agent」恢复；agent 打开的页面在对话里是一张带「打开」按钮的卡片，浏览器默认在后台跑，点了才展开面板（设置里可以改成自动打开）。浏览器宿主是 daemon 托管的独立进程 `packages/browser-host`，core 和桌面端重启都不会丢标签页。

## 0.6.2 — 2026-10-01

### 修复

- 回合的耗时和 token 不再在折叠行和底部各印一遍。折叠行只说工作本身：`2 步 · 1 分 38 秒`，耗时按第一个工具调用到回复开始算；回合的结果、总耗时和 token 只在回复下面读一次，有文件改动时在改动汇总那一行，没有时合并进回复的操作行，两处耗时格式统一。参考了 lobehub 和 cherry-studio 的分法（`3fea945`）。

## 0.6.1 — 2026-10-01

### 改进

- 头部分支 chip 弹出的 git 状态面板重排：主项目和附加项目分组列出，和输入框上方的项目菜单同一套标题，主项目的文件夹图标用赤陶；分支做成带图标的 chip，「复制」变成图标按钮；状态压成一行（● 改动数、↑ 领先 ↓ 落后或「已同步」、远程名）；切换 / 新建 / Commit & Push 改成带图标的小按钮，只有当下能提交的那个用赤陶。会话和任务检视器里的分支区一起换了（`8262c43`）。

### 修复

- 输入框上方的项目菜单不再冲出窗口底部：菜单打开后「最近项目」才加载进来，之前位置只在打开那一刻算一次，长高后从那个 top 往下长，把「选择文件夹…」顶到了窗口外。现在面板尺寸一变就重新定位（`2bc1c45`）。
- 回合有文件改动时，折叠的工作内容从它自己所在的位置展开：之前带箭头的「完成 · N 步 · …」放在底部改动汇总的操作行上，点下去却是顶部展开。现在折叠区永远带自己的头部，底部那行只读结果（`aec86aa`）。
- 回合头部的 Agent 名、模型名和图标跟随设置里的聊天字号，之前写死 12px / 24px，字号调大后和旁边的时间错位（`e4dabeb`）。

## 0.6.0 — 2026-09-30

### 新功能

- Agent 可以把写好的 HTML / SVG 直接展示在对话里：Curia 的 MCP server 给每个聊天多了一个 `show_preview` 工具，调用后那一条下面出现一张卡，里面是页面本身——沙箱 iframe，不能联网、碰不到 Curia，跟随浅深色，同目录的样式和图片能引用，改了文件点「重新加载」就是新版。只有 Agent 明确调用才渲染，写出来的 HTML 文件本身仍是普通的编辑行（`ce1fb56`）。
- 会话的项目可以在 dock 里改：第一个芯片显示会话在哪些项目里工作，菜单里增删主项目之外的项目；空闲的聊天 Agent 会在原 session 上重启以拿到新目录（`8c16cd6`）。

### 修复

- 打包后的 App 里 `show_preview` 的卡不再是白屏：构建时注入的 CSP 没有放行 `antumi-preview:` 的 iframe，默认的 `default-src 'self'` 把整个 frame 拦掉了，现在加上 `frame-src antumi-preview:`（`f146a77`）。
- 装了新版 App 后不再继续用旧的 core：core 把自己的版本写进 `core.json`，App 启动时发现比自己旧（或没写版本）就让它退出、换上随附的新 core；会话在 daemon 里，Agent 不受影响。之前 App 升级后一直在跟昨天启动的 core 说话，core 侧的新功能都不生效（`2e02e4a`）。

## 0.5.1 — 2026-09-30

### 修复

- 修正 Codex 回合 token 用量：按整轮累计输入与输出；旧事件只有总量时显示总 token；恢复会话时不把重放的上一轮用量算进去（`c4c70f3`）。

## 0.5.0 — 2026-09-30

### 新功能

- 排队的消息挪到 dock 最上面，不再挤在改动芯片和输入框之间；只有一条时一行显示，多条时折成「N 条排队 · 下一条：…」点开再看；每条的「立刻插入 / 编辑 / 删除」改成图标（`73ef6fb`、`cf438c4`）。
- 回合结束的「完成 · N 秒 · ↑ ↓ token」并到最后那条回复的操作行里，不再单独占一行（`c683387`）。
- Codex 的回合也有 token 用量了：运行中那一行实时显示，结束行带「↑ ↓」，从 Codex 每一步的 `tokenUsage` 里取（`bc639fd`）。旧会话的日志里没存，只有新回合有。

## 0.4.1 — 2026-09-30

### 修复

- 会话运行中最下方那一行不再在 Agent 等你确认时消失：它一直在，计时继续走，显示「等你回答」；回合结束后只剩子 Agent 在跑时，显示「N 个子 Agent 后台运行中」（`a8f5f8c`、`3ba0d07`）。
- 那一行只留数字：用时、这一轮已写出的 token、后台子 Agent 数、当前在做哪类事；Agent 正在做什么本来就在它上面的消息流里，不再重复一遍（`9ab6abf`、`0d202ec`）。Claude Code 会话的 token 数随每条消息实时更新，Codex 只在回合结束时报，没有这一段。

## 0.4.0 — 2026-09-30

### 新功能

- 后台子 Agent 不再一派出就打勾：它跑着的时候保持进行中，会话也算忙（「等 N 个子 Agent 回来」）；子 Agent 回来后 Claude Code 自己开的那一轮有了自己的回合（折叠头写「子 Agent 回来后继续」），不再散落在上一轮的「完成」下面。子 Agent 行尾显示它用了多少次工具、多少 token（`b7ef95e`）。
- 计划等你确认时，计划本身就显示在确认卡里（长的折起来），回答方式和命令确认一样是编号单选：执行并逐项确认、执行并自动接受编辑、继续规划并附一句话；只能规划的会话则是先保存（`f4c06f4`）。
- 命令的确认卡以 Agent 自己说的用途做标题，程序名放小字，完整命令收在下面的代码块里，超过三行折起（`17792a2`）。
- 回复里提到的文件名点不到时，core 会在项目里按名字找（`git ls-files`，忽略的文件不算），找到最浅的那个显示出来（`cef940f`）。

### 修复

- 输入框右侧的上下文圆环和填色的发送 / 中断按钮之间留出了距离（`18a4c84`）。

## 0.3.0 — 2026-09-30

### 新功能

- 等你处理的确认请求和提问不再叠在输入框上方，而是接管输入框的位置：几个同时等着时顶上一排 tab 切换，一次显示一张；提问多了「补充说明」和「直接回复」两种答法，Esc 不回答、Enter 提交（`10fa85c`）。
- Agent 处理时写的消息排成列表放在输入框上方，回合完成后一条一条按顺序发出，下一条等上一条的回合结束；回合中断或失败时整组扣住，先放第一条。每条可以编辑、删除，Claude Code 的会话还可以「立刻插入」（⌘Enter）到进行中的回合里，插入的消息在聊天里标着「追加指令」（`9a189a7`）。
- 回合进行中，工具行右侧有秒表，「正在处理」那行显示 Agent 正在说的最后一句话；回合结束的那行带上做了多少步，展开后可以一次「展开每一步」（`12d8681`）。思考块的时长精确到 0.1 秒，长思考在 240px 内滚动（`02280f3`）。
- 按钮、输入框和设置里的分段控件统一成一套：32px 高、8px 圆角、跟随页面字体，主按钮不再加粗（`eea9c15`）。

## 0.2.0 — 2026-09-30

### 新功能

- 聊天界面按 lobehub 的骨架重排：中性灰阶配色，赤陶色只留给需要你操作的地方；每个回合开头一行 Agent、模型和时间，结束行带上这一轮的 token 用量（Claude Code）；工具调用、文件编辑、子 Agent、待办和改动汇总都改成同一节奏的折叠行，确认请求改成编号单选（数字键选、Enter 提交），选择题的选中用底色和勾表示。
- 设置里可以改聊天字体：系统、随 Curia 打包的 Geist，或衬线；聊天字号也在设置里调。
- 会话可以在聊天界面里运行：消息、工具调用、diff、确认请求和提问都画成卡片，设置里选默认用终端还是聊天界面，每次新建、继续和移交也可以另选。Claude Code 走 stream-json（`e4468f0`），Codex 走 app-server（`8be6445`），界面见 `b109995`。
- daemon 可以用 stdio 管道托管 Agent，和 PTY 一样在 core、桌面端重启时不中断（`49d037a`）。
- 聊天界面里等你处理的确认请求和提问固定在输入框上方，输入框上方显示项目里未提交的改动，↑ 跳回上一条自己的消息（`0c72fe6`）。
- 聊天界面可以切换权限模式、模型和推理强度，并显示上下文用了多少；会话记住选择，下次继续时沿用（`e5e82ee`、`357f324`、`0944091`）。Claude Code 规划模式拿出的计划显示在右侧检查器的「计划」页（`1ea539c`），Codex 也能用它自己的 plan 模式规划（`4e5c600`）。「全部放行」要先在设置里打开。
- Agent 处理时可以先写下一条消息，回合结束后自动发出，回合被中断时留着等你决定（`66d4944`）；输入框上方显示 Agent 的待办进度（`7d8679a`）。
- 聊天界面的会话没有「停止」状态：发消息就会接着聊（`41347f3`），空闲 30 分钟的 Agent 进程由 Curia 结束，下次发消息再启动（`9e01bff`、`0eef5be`）；Agent 不在时也能改权限模式、模型和推理强度（`dfdf6b6`）。
- 默认用聊天界面时，新建会话不再弹窗：在新会话页面里选 Agent、项目、起始权限模式、模型和推理强度，发出第一条消息即开始（`308ba5e`、`5fb18ee`、`7297c9e`）。
- 多个项目有了「主项目」：列表第一项就是主项目，可以用「设为主项目」调整。多仓库任务的 Agent 在主项目的 worktree 里启动，其他仓库的 worktree 用 `--add-dir` 开放，不再在放着所有 worktree 的父目录里启动；细化和会话以主项目的原目录为当前目录。任务在执行中、细化中、启动准备期间和废弃后不能改项目。新的启动方式需要新版 core。
- 任务也能在聊天界面里进行：细化和执行合成一个「开始」，Agent 先在规划模式下拿出计划，确认后才改代码；依赖没完成的任务只读规划，可以保存计划，等依赖完成后开始执行时交给 Agent；做完了点「提交验收」，验收后想接着改直接发消息（`03054cd`、`039aa3e`、`9658321`）。
- 聊天界面的消息可以带图片：粘贴、拖入，或点输入框下方的「＋」添加，一条最多 10 张；Claude Code 在消息里直接收到图片，Codex 收到图片路径，排队的消息也带着图片。
- Codex 派出的子 Agent 和 Claude Code 的一样画成子 Agent 卡片：交代的指令、进行状态和它报告的结果（`3201ab9`）。
- 任务分支改为从 origin 的默认分支拉出，先拉取最新的，以前是从项目当前检出的分支拉出；任务详情里可以为每个项目另选起点，分支建好后记下从哪里拉出（`7651572`、`5d8c3be`、`7d78110`）。只读规划和细化也读这个起点的代码，放在一个没有分支的只读副本里，开始执行后移除（`d1e4941`）。
- 界面上的「自由会话」改叫「会话」，和左侧列表的标题一致。
- 会话标题栏的分支标签可以切换分支、新建分支：Agent 工作时、有未提交改动时不切换，切换后聊天里的 Agent 会在下一条消息前得知（`14b3efe`、`f2a307a`）。
- 状态栏显示 Curia 建的 worktree 有多少、占多大、几个可以清理，点开是 worktree 页面：按能不能清理分组列出，可以批量清理，分支和提交保留，之后继续修改会从分支重建；已完成、已废弃任务的菜单里也能清理（`58bfc03`、`9373b59`）。

- `pnpm dist:mac` 用 electron-builder 打包 macOS 应用：App 启动时自动拉起随附的 core 和 daemon（Electron 自带的 Node 运行，无需安装 Node），退出 App 它们照常存活；产物未签名，首次打开需右键-打开。

### 修复

- daemon 和 core 之间的连接不再把跨数据块的多字节字符解码成乱码：以前可能让终端回放里的中文出现乱码，也会让偏移量算错（`59f0c6e`）。
- Codex 子 Agent 的命令和回复不再混进主聊天，它的回合结束也不再提前结束主回合（`b2fb3f2`）。
- 手动删掉的任务 worktree 目录在继续任务时能重建，以前会报「创建 git worktree 失败」（`8aac000`）。

## 0.1.0（2026-09-28）

第一个带版本号的版本，是开发者预览版：需要从源码运行，步骤见 README 的「快速开始」。协议版本为 7。

### 包含的功能

- **任务**：记下标题、完善详情，交给 Claude Code 或 Codex 在独立的 git worktree 里执行。支持多项目、任务之间的依赖和图片附件。
- **细化**：Agent 以只读方式和你把任务聊清楚，再通过 MCP 工具提交方案，由你选择替换、追加或放弃。
- **待验收**：执行结束后先进入待验收，接受之后才算完成，依赖它的任务也在这时才能执行。不满意可以带着修改意见继续，也可以废弃重做。
- **检查器**：任务终端旁边列出 Agent 的提交、改动的文件和每个文件的 diff，以及分支状态。
- **自由会话**：不绑定任务的持续对话，可以在 Claude Code 和 Codex 之间移交。支持按标题、项目名和聊天内容搜索。头部显示当前分支和 git 状态，也有自己的检查器。
- **终端面板**：状态栏右下角的按钮（或 Ctrl+`）打开你自己的 shell，可以开多个标签。
- **Jira 收件箱**：同步 issue，导入成任务。
- **命令行**：在终端里新建、编辑和执行任务。
- **进程分离**：daemon 托管所有终端进程，关闭窗口不会影响正在运行的 Agent 和 shell。

### 自初次导入以来的变化

新功能：

- 会话列表支持搜索（`512b295`），也能搜索聊天内容（`053ad1d`）。
- 会话头部显示当前分支（`e619302`），点开能看到未提交的改动和与远程的差距（`b422e4b`）。
- 任务终端的头部改成和会话一致的布局（`50e5f01`）。
- 会话显示 Agent 最后是怎么结束的：已退出、已停止、异常退出或未启动（`ca293bc`）。
- 任务新增「待验收」状态（`8feb736`）。
- 任务检查器（`7ea2297`）和会话检查器（`25ac800`）。
- 终端面板（`4a5d703`）。

修复：

- Codex 自己生成标题时发出的那一轮，不再被当成用户消息，也不再让任务显示成等你回复（`fbcbb52`、`eb89a56`）。
- 找不到 Agent 命令时给出明确提示，不再静默地以 code 1 退出（`28dfb4c`）。
- 任务详情里的项目卡片不再显示分支，窄栏里项目名不再断行（`69d0d74`）。
- 只恢复真正保存过消息的 Claude 会话，避免 `No conversation found` 错误（`561da9a`）。
- 移交时的提示词不再被记成会话消息，也不再被拿来当标题（`b0f8227`）。

### 破坏性改动

- 任务状态新增 `review`（待验收），`PROTOCOL_VERSION` 升到 7。桌面端、CLI 和 core 需要一起更新。已有的「已执行」任务直接变成「已完成」，不需要迁移数据（`8feb736`）。

### 升级说明

- 数据库会在 core 启动时自动升级，新增的字段和表都不影响已有数据。
