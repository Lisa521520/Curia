// Modified for Curia; see MODIFICATIONS.md.
import { common } from '@kit.AbilityKit';
import { Session } from '../session/session';
import { folderName } from '../model/conversation';
import { say } from '../model/words';
import { sessionFor } from '../common/SessionPage';
import { AgentChips, StartOptionsView, StartPick, loadModels } from '../common/StartOptions';
import { PALETTE_KEY, Radius, Space, currentColors } from '../common/Theme';
import { PaletteColors } from '../model/palettes';
import { pickFiles, readPickedFile } from '../platform/DocumentPicker';
import { PickedFile, PendingFile } from '../model/picked-file';
import { MAX_CHAT_FILES, MAX_FILE_BYTES, fileSizeLabel } from '../model/uploaded-files';
import { LOCKED_KEY } from '../platform/AppLock';

@Builder
export function NewConversationBuilder(name: string, param: Object) {
  NewConversationPage()
}

// A new conversation, as on the Android app: the first message with where it runs and the send
// button, then the agent and how it starts. Only in recent projects, which is all core takes from a
// phone.
@Component
struct NewConversationPage {
  @StorageProp(PALETTE_KEY) colors: PaletteColors = currentColors();
  @StorageProp(LOCKED_KEY) locked: boolean = false;
  @State text: string = '';
  @State projects: string[] | null = null;
  @State picked: string[] = [];
  @State agents: string[] | null = null;
  @State agentsFailed: boolean = false;
  @State pick: StartPick = new StartPick();
  @State worktree: boolean = false;
  // What the computer said of each project; one not answered for yet counts as git, so the choice
  // does not flicker away while it is asked.
  @State git: Map<string, boolean> = new Map<string, boolean>();
  @State choosingProjects: boolean = false;
  @State busy: boolean = false;
  @State pickingFiles: boolean = false;
  @State files: PickedFile[] = [];
  private fileComputer: string | null = null;
  private session: Session | null = null;
  private pathStack: NavPathStack | null = null;

  aboutToAppear(): void {
    const session = sessionFor(this.getUIContext().getHostContext() as common.UIAbilityContext);
    this.session = session;
    this.loadProjects();
    this.loadAgents();
  }

  private async loadProjects(): Promise<void> {
    if (this.session === null) return;
    const projects = await this.session.recentProjects();
    this.projects = projects;
    if (this.picked.length === 0 && projects.length > 0) this.setPicked([projects[0]]);
  }

  private async loadAgents(): Promise<void> {
    if (this.session === null) return;
    this.agentsFailed = false;
    this.agents = null;
    const agents = await this.session.readyAgents();
    this.agentsFailed = agents === null;
    this.agents = agents ?? [];
    if (agents !== null && agents.length > 0) this.pickAgent(agents[0]);
  }

  private pickAgent(agent: string): void {
    const pick = new StartPick();
    pick.agent = agent;
    this.pick = pick;
    if (this.session !== null) loadModels(this.session, pick);
  }

  private setPicked(paths: string[]): void {
    this.picked = paths;
    for (const path of paths) {
      if (!this.git.has(path)) this.askGit(path);
    }
  }

  private async askGit(path: string): Promise<void> {
    if (this.session === null) return;
    const answer = await this.session.isGitProject(path);
    const next = new Map<string, boolean>(this.git);
    // Not knowing counts as git, and is not asked again.
    next.set(path, answer ?? true);
    this.git = next;
  }

  private toggleProject(path: string): void {
    const at = this.picked.indexOf(path);
    if (at < 0) this.setPicked(this.picked.concat([path]));
    else if (this.picked.length > 1) this.setPicked(this.picked.filter((each: string) => each !== path));
  }

  // Core lays out a worktree of every project, so each must be a git repo.
  private worktreeOffered(): boolean {
    return this.picked.length > 0 && this.picked.every((path: string) => this.git.get(path) !== false);
  }

  private ready(): boolean {
    return this.picked.length > 0 && this.pick.agent !== null && (this.text.trim().length > 0 || this.files.length > 0) && !this.busy && !this.pickingFiles && !this.pick.loading && (this.files.length === 0 || (this.session?.filesSupported() === true && this.session.current === this.fileComputer));
  }

  private async addFiles(): Promise<void> {
    const session = this.session;
    if (session === null || !session.filesSupported()) return;
    const origin = session.current;
    if (this.fileComputer !== origin) this.files = [];
    this.fileComputer = origin;
    const room = MAX_CHAT_FILES - this.files.length;
    if (room <= 0) return;
    this.pickingFiles = true;
    try {
      const picked = await pickFiles(this.getUIContext().getHostContext() as common.UIAbilityContext, room);
      if (session.current !== origin) return;
      for (const file of picked) {
        if (file.size > MAX_FILE_BYTES) { session.fileError(say('file_too_large')); continue; }
        if (this.files.length < MAX_CHAT_FILES && !this.files.some((each: PickedFile) => each.uri === file.uri)) {
          this.files = this.files.concat([file]);
        }
      }
    } finally { this.pickingFiles = false; }
  }

  private async start(): Promise<void> {
    const session = this.session;
    const agent = this.pick.agent;
    if (session === null || agent === null || !this.ready()) return;
    this.busy = true;
    const files: PendingFile[] = this.files.map((file: PickedFile): PendingFile => {
      return { name: file.name, read: (): Uint8Array => readPickedFile(file.uri, MAX_FILE_BYTES) };
    });
    const id = await session.startConversation({
      files: files,
      agent: agent, projectPaths: this.picked, worktree: this.worktree && this.worktreeOffered(), text: this.text.trim(),
      permissionMode: this.pick.shownMode(null), modelProvider: this.pick.provider, model: this.pick.pickedModel(), effort: this.pick.pickedEffort()
    });
    this.busy = false;
    if (id === null || this.pathStack === null) return;
    this.pathStack.replacePathByName('chat', id);
  }

  private projectLabel(): string {
    if (this.picked.length === 0) return '…';
    const first = folderName(this.picked[0]);
    return this.picked.length > 1 ? `${first} +${this.picked.length - 1}` : first;
  }

  // The chips read the page's state as they draw: a builder's arguments are taken once.
  @Builder
  ProjectChip() {
    Row({ space: 6 }) {
      SymbolGlyph($r('sys.symbol.folder'))
        .fontSize(14)
        .fontColor([this.colors.textMuted])
      Text(this.projectLabel())
        .fontSize(13)
        .fontWeight(FontWeight.Medium)
        .fontColor(this.colors.text)
        .maxLines(1)
        .textOverflow({ overflow: TextOverflow.Ellipsis })
        .constraintSize({ maxWidth: 150 })
        .flexShrink(1)
    }
    .height(32)
    .padding({ left: Space.md, right: Space.md })
    .borderRadius(Radius.pill)
    .backgroundColor(this.colors.raised)
    .flexShrink(1)
    .accessibilityGroup(true)
    .accessibilityText($r('app.string.projects'))
    .accessibilityDescription(this.projectLabel())
    .onClick(() => {
      this.choosingProjects = true;
    })
  }

  @Builder
  WorktreeChip() {
    Row({ space: 6 }) {
      SymbolGlyph($r('sys.symbol.plus_square_on_square'))
        .fontSize(14)
        .fontColor([this.worktree ? this.colors.accent : this.colors.textMuted])
      Text($r('app.string.new_worktree'))
        .fontSize(13)
        .fontWeight(FontWeight.Medium)
        .fontColor(this.worktree ? this.colors.accent : this.colors.text)
    }
    .height(32)
    .padding({ left: Space.md, right: Space.md })
    .borderRadius(Radius.pill)
    .backgroundColor(this.worktree ? this.colors.accentSoft : this.colors.raised)
    .accessibilityDescription(this.worktree ? say('current') : '')
    .onClick(() => {
      this.worktree = !this.worktree;
    })
  }

  @Builder
  ProjectsSheet() {
    Scroll() {
      Column({ space: Space.md }) {
        Text($r('app.string.projects_hint'))
          .fontSize(13)
          .lineHeight(19)
          .fontColor(this.colors.textMuted)
        Column() {
          ForEach(this.projects ?? [], (path: string) => {
            Row({ space: Space.md }) {
              Column({ space: 2 }) {
                Text(this.picked.length > 0 && this.picked[0] === path ? say('primary_project_name', folderName(path)) : folderName(path))
                  .fontSize(16)
                  .fontColor(this.colors.text)
                Text(path)
                  .fontSize(12)
                  .fontColor(this.colors.textMuted)
                  .maxLines(1)
                  .textOverflow({ overflow: TextOverflow.Ellipsis })
              }
              .alignItems(HorizontalAlign.Start)
              .layoutWeight(1)
              if (this.picked.indexOf(path) >= 0) {
                SymbolGlyph($r('sys.symbol.checkmark'))
                  .fontSize(18)
                  .fontColor([this.colors.accent])
              }
            }
            .width('100%')
            .padding({ left: Space.lg, right: Space.lg, top: Space.md, bottom: Space.md })
            .accessibilityGroup(true)
            .accessibilityDescription(this.picked.indexOf(path) >= 0 ? say('current') : '')
            .onClick(() => this.toggleProject(path))
          }, (path: string) => `${path}:${this.picked.indexOf(path)}`)
        }
        .borderRadius(Radius.lg)
        .backgroundColor(this.colors.surface)
        .border({ width: 0.5, color: this.colors.border })
      }
      .alignItems(HorizontalAlign.Start)
      .padding({ left: Space.lg, right: Space.lg, bottom: Space.xxl })
    }
    .align(Alignment.Top)
  }

  build() {
    NavDestination() {
      if (this.projects !== null && this.projects.length === 0) {
        Text($r('app.string.no_recent_projects'))
          .fontSize(15)
          .fontColor(this.colors.textMuted)
          .padding(Space.xl)
      } else {
        Scroll() {
          Column({ space: Space.lg }) {
            Column({ space: Space.sm }) {
              ForEach(this.files, (file: PickedFile) => {
                Row({ space: Space.sm }) {
                  SymbolGlyph($r('sys.symbol.doc_plaintext'))
                    .fontSize(18)
                    .fontColor([this.colors.textMuted])
                  Column({ space: 2 }) {
                    Text(file.name)
                      .fontSize(13)
                      .fontColor(this.colors.text)
                      .maxLines(1)
                      .textOverflow({ overflow: TextOverflow.Ellipsis })
                    if (file.size >= 0) {
                      Text(fileSizeLabel(file.size)).fontSize(11).fontColor(this.colors.textMuted)
                    }
                  }
                  .alignItems(HorizontalAlign.Start)
                  .layoutWeight(1)
                  Button({ type: ButtonType.Circle }) {
                    SymbolGlyph($r('sys.symbol.xmark')).fontSize(12).fontColor([this.colors.textMuted])
                  }
                  .width(24)
                  .height(24)
                  .backgroundColor(Color.Transparent)
                  .accessibilityText($r('app.string.remove_file'))
                  .enabled(!this.busy)
                  .onClick(() => {
                    this.files = this.files.filter((each: PickedFile) => each.uri !== file.uri);
                  })
                }
                .width('100%')
                .padding(Space.sm)
                .backgroundColor(this.colors.raised)
                .borderRadius(Radius.md)
              }, (file: PickedFile) => file.uri)
              TextArea({ text: this.text, placeholder: $r('app.string.first_message_placeholder') })
                .fontSize(16)
                .fontColor(this.colors.text)
                .backgroundColor(Color.Transparent)
                .constraintSize({ minHeight: 96, maxHeight: 220 })
                .defaultFocus(true)
                .onChange((value: string) => {
                  this.text = value;
                })
              Row({ space: Space.sm }) {
                if (this.session?.filesSupported() === true) {
                  Button({ type: ButtonType.Circle }) {
                    SymbolGlyph($r('sys.symbol.doc_plaintext'))
                      .fontSize(18)
                      .fontColor([this.colors.text])
                  }
                  .width(36)
                  .height(36)
                  .backgroundColor(this.colors.raised)
                  .enabled(!this.busy && !this.pickingFiles && this.files.length < MAX_CHAT_FILES)
                  .accessibilityText($r('app.string.add_file'))
                  .onClick(() => this.addFiles())
                }
                this.ProjectChip()
                Blank()
                Button({ type: ButtonType.Circle }) {
                  if (this.busy) {
                    LoadingProgress()
                      .width(20)
                      .height(20)
                      .color(this.colors.accentText)
                  } else {
                    SymbolGlyph($r('sys.symbol.arrow_up'))
                      .fontSize(18)
                      .fontColor([this.ready() ? this.colors.accentText : this.colors.text3])
                  }
                }
                .width(38)
                .height(38)
                .enabled(this.ready())
                .backgroundColor(this.ready() ? this.colors.accent : this.colors.raised)
                .accessibilityText($r('app.string.send'))
                .onClick(() => {
                  this.start();
                })
              }
              .width('100%')
            }
            .width('100%')
            .padding({ left: Space.md, right: Space.md, top: Space.md, bottom: Space.sm })
            .borderRadius(Radius.xl)
            .backgroundColor(this.colors.surface)
            .border({ width: 1, color: this.colors.border })
            .bindSheet(this.choosingProjects && !this.locked, this.ProjectsSheet(), {
              height: SheetSize.MEDIUM,
              title: { title: $r('app.string.projects') },
              backgroundColor: this.colors.bg,
              onDisappear: () => {
                this.choosingProjects = false;
              }
            })
            if (this.worktreeOffered()) {
              Row() {
                this.WorktreeChip()
              }
              .width('100%')
            }
            if (this.worktree && this.worktreeOffered()) {
              Text(this.picked.length > 1 ? $r('app.string.worktrees_hint') : $r('app.string.worktree_hint'))
                .fontSize(13)
                .fontColor(this.colors.textMuted)
            }
            Column({ space: Space.sm }) {
              Text($r('app.string.agent'))
                .fontSize(13)
                .fontWeight(FontWeight.Medium)
                .fontColor(this.colors.textMuted)
                .padding({ left: Space.xs })
              if (this.agentsFailed) {
                Text($r('app.string.agents_unavailable'))
                  .fontSize(13)
                  .fontColor(this.colors.textMuted)
                Button($r('app.string.retry'))
                  .height(46)
                  .fontSize(15)
                  .fontWeight(FontWeight.Medium)
                  .borderRadius(Radius.md)
                  .backgroundColor(this.colors.raised)
                  .fontColor(this.colors.text)
                  .onClick(() => {
                    this.loadAgents();
                  })
              } else if (this.agents !== null && this.agents.length === 0) {
                Text($r('app.string.no_agents'))
                  .fontSize(13)
                  .fontColor(this.colors.textMuted)
              }
              AgentChips({ agents: this.agents ?? [], picked: this.pick.agent ?? '', onPick: (agent: string) => this.pickAgent(agent) })
            }
            .alignItems(HorizontalAlign.Start)
            .width('100%')
            if (this.pick.agent !== null) {
              StartOptionsView({ pick: this.pick, session: this.session })
            }
          }
          .padding({ left: Space.lg, right: Space.lg, top: Space.sm, bottom: Space.xxl })
        }
        .align(Alignment.Top)
        .height('100%')
      }
    }
    .title($r('app.string.new_conversation'))
    .backgroundColor(this.colors.bg)
    .onReady((context: NavDestinationContext) => {
      this.pathStack = context.pathStack;
    })
  }
}
