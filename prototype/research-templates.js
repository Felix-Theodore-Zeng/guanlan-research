const TEMPLATE_STORAGE = 'research.terminal.templates.v1';

export function showResearchTemplates({ openUtility, capture, apply, undo, hasUndo, addRSI, toast }) {
  const stored = localStorage.getItem(TEMPLATE_STORAGE);
  const templates = stored ? JSON.parse(stored) : [];
  if (!Array.isArray(templates)) throw Error('研究模板存储不可读取');
  openUtility('研究模板', '', `
    <div class="settings-form">
      <label>为当前布局命名<input class="field-input" id="template-name" maxlength="40" placeholder="例如盘前、午间或收盘"></label>
      <button class="secondary-button" id="template-save">保存当前布局为模板</button>
      <label>搜索模板或操作<input class="field-input" id="template-search" type="search"></label>
      <select class="field-input" id="template-choice" aria-label="模板或操作"></select>
      <p id="template-preview" role="status"></p>
      <div class="utility-actions"><button class="secondary-button" id="template-undo">撤销上次套用</button><button class="primary-button" id="template-apply" disabled>应用预览</button></div>
    </div>`);
  const field = name => document.querySelector(`#template-${name}`);
  const search = field('search'), choice = field('choice'), preview = field('preview');
  const applyButton = field('apply');
  const options = () => [...templates, { id: 'add-rsi', name: '添加 RSI（14 周期）' }];

  function describe() {
    const template = templates.find(item => item.id === choice.value);
    if (template) {
      const { layout, workspace, global, compare } = template.state;
      const charts = workspace === 'compare' ? compare : global.slice(0, layout);
      preview.textContent = `${template.name} · ${charts.length} 图 · ${charts.map(c => `${c.assetId} ${c.timeframe}`).join(' / ')}。恢复布局、来源及指标设置。`;
    } else if (choice.value === 'add-rsi') {
      preview.textContent = '在当前图表添加 RSI，使用 14 周期和收盘价。';
    } else preview.textContent = '';
    applyButton.disabled = !choice.value;
  }

  function showChoices(selected = '') {
    const query = search.value.trim().toLowerCase();
    choice.replaceChildren(new Option('请选择', ''), ...options()
      .filter(item => item.name.toLowerCase().includes(query))
      .map(item => new Option(item.name, item.id)));
    choice.value = selected;
    describe();
  }

  search.oninput = () => showChoices();
  choice.onchange = describe;
  field('save').onclick = () => {
    try {
      const name = field('name').value.trim();
      if (!name) throw Error('请填写模板名称');
      if (templates.some(item => item.name === name)) throw Error('同名模板已存在，请使用另一个名称');
      const template = { id: crypto.randomUUID(), name, state: capture() };
      localStorage.setItem(TEMPLATE_STORAGE, JSON.stringify([...templates, template]));
      templates.push(template);
      search.value = '';
      field('name').value = '';
      showChoices(template.id);
      toast('模板已保存到此浏览器');
    } catch (error) { toast(error.message); }
  };
  applyButton.onclick = () => {
    try {
      const item = templates.find(template => template.id === choice.value);
      if (item) apply(item.state);
      else if (choice.value === 'add-rsi') addRSI();
      else return;
      document.querySelector('#utility-dialog').close();
      toast(item ? '已套用研究模板，可从研究模板菜单撤销' : '已添加 RSI，可从研究模板菜单撤销');
    } catch (error) { toast(error.message); }
  };
  field('undo').disabled = !hasUndo();
  field('undo').onclick = () => {
    undo();
    document.querySelector('#utility-dialog').close();
    toast('已恢复套用前的工作区');
  };
  showChoices();
}
