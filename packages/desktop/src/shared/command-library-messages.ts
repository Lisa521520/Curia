export const COMMAND_LIBRARY_MESSAGES = {
  'CommandLibrary.help': {
    zh: '指令保存在当前后端。在对话中输入 / 选择指令，名称后的内容会替换 $ARGUMENTS。',
    en: 'Commands are saved on the current backend. Type / in a conversation to choose one. Text after its name replaces $ARGUMENTS.'
  },
  'CommandLibrary.warning': {
    zh: '固定后，点击对话上方不含 $ARGUMENTS 的指令会直接发送。',
    en: 'Clicking a pinned command without $ARGUMENTS sends it immediately.'
  },
  'CommandLibrary.discard': { zh: '放弃尚未保存的修改？', en: 'Discard unsaved changes?' },
  'CommandLibrary.leave': { zh: '放弃修改', en: 'Discard' },
  'CommandLibrary.failed': { zh: '操作失败，请重试。', en: 'Something went wrong. Try again.' },
  'CommandLibrary.changed': {
    zh: '连接已切换或指令已失效。请复制需要保留的内容，再新建或重新选择指令。',
    en: 'The connection changed or the command is unavailable. Copy anything you need before creating or selecting a command.'
  },
  'CommandLibrary.invalid': {
    zh: '名称限 1–40 个字符，以英文字母或数字开头，可含 _、: 和 -。指令内容限 1–20000 个字符。',
    en: 'Use 1–40 letters, digits, underscores, colons or hyphens, starting with a letter or digit. The prompt must contain 1–20,000 characters.'
  },
  'CommandLibrary.duplicate': { zh: '此范围内已有同名指令。', en: 'This name is already used in this scope.' },
  'CommandLibrary.removeConfirm': { zh: '删除此指令并放弃未保存的修改？', en: 'Delete this command and discard unsaved changes?' },
  'CommandLibrary.remove': { zh: '删除', en: 'Delete' },
  'CommandLibrary.review': {
    zh: '审阅 $ARGUMENTS，按严重程度列出缺陷、证据及缺失的测试。',
    en: 'Review $ARGUMENTS. List defects by severity, with evidence and missing tests.'
  },
  'CommandLibrary.diagnose': {
    zh: '定位故障 $ARGUMENTS。先复现，再根据证据解释根因和最小修复方案。',
    en: 'Diagnose $ARGUMENTS. Reproduce the issue, then explain the root cause and smallest fix using evidence.'
  },
  'CommandLibrary.verify': {
    zh: '验收 $ARGUMENTS。检查主路径、异常路径和相关回归，列出证据和未验证项。',
    en: 'Verify $ARGUMENTS. Check normal and error paths and related regressions. Report evidence and unverified areas.'
  },
  'CommandLibrary.offline': { zh: '后端未连接。', en: 'Backend disconnected.' },
  'CommandLibrary.unsupported': { zh: '当前后端不支持指令库。', en: 'This backend does not support commands.' },
  'CommandLibrary.loading': { zh: '正在加载指令…', en: 'Loading commands…' },
  'CommandLibrary.retry': { zh: '重试', en: 'Retry' },
  'CommandLibrary.new': { zh: '新建指令', en: 'New command' },
  'CommandLibrary.search': { zh: '搜索指令或项目', en: 'Search commands or projects' },
  'CommandLibrary.empty': { zh: '暂无匹配的指令', en: 'No matching commands' },
  'CommandLibrary.global': { zh: '所有对话', en: 'All conversations' },
  'CommandLibrary.examples': { zh: '从示例开始', en: 'Start from an example' },
  'CommandLibrary.name': { zh: '指令名称', en: 'Command name' },
  'CommandLibrary.description': { zh: '说明', en: 'Description' },
  'CommandLibrary.scope': { zh: '项目路径（留空则全局可用）', en: 'Project path (blank for all)' },
  'CommandLibrary.prompt': { zh: '指令内容', en: 'Prompt' },
  'CommandLibrary.save': { zh: '保存', en: 'Save' },
  'CommandLibrary.pin': { zh: '固定', en: 'Pin' },
  'CommandLibrary.unpin': { zh: '取消固定', en: 'Unpin' },
  'CommandLibrary.full': { zh: '指令数量已达上限。', en: 'Command limit reached.' },
  'CommandLibrary.args': { zh: '试填参数', en: 'Try arguments' },
  'CommandLibrary.preview': { zh: '展开预览', en: 'Expanded preview' },
  'CommandLibrary.copy': { zh: '复制预览', en: 'Copy preview' }
} as const
