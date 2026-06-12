let hotpotData = [];
let network = null;
let chainHistory = [];  // 思维链历史记录
let totalHops = 0;
let totalDocs = 0;
// API地址可配置，默认尝试连接本地API，失败时使用本地数据
const API_URL = (window.API_BASE_URL) || (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') 
    ? 'http://localhost:5000/api' 
    : null;

// 初始化应用
async function initApp() {
    try {
        await loadDataFromAPI();
        await updateStatistics();
        initNetwork();
        
        document.getElementById('queryInput').addEventListener('keyup', function(e) {
            if (e.key === 'Enter') {
                executeQuery();
            }
        });
        
        console.log('应用初始化完成，数据量:', hotpotData.length);
    } catch (error) {
        console.error('初始化失败:', error);
        alert('无法连接到数据库，请确保API服务已启动');
    }
}

// 从API或本地加载数据
async function loadDataFromAPI() {
    console.log('尝试加载数据...');
    
    // 1. 优先尝试从API加载（需要ArangoDB服务）
    if (API_URL) {
        try {
            const response = await fetch(`${API_URL}/questions?per_page=100`);
            if (response.ok) {
                hotpotData = await response.json();
                console.log('从API加载数据:', hotpotData.length, '条');
                return;
            }
        } catch (error) {
            console.log('API连接失败');
        }
    }
    
    // 2. 尝试加载真实数据文件
    try {
        const response = await fetch('hotpotqa_train.json');
        if (response.ok) {
            const data = await response.json();
            console.log('从文件加载真实数据:', data.length, '条');
            hotpotData = data;
            return;
        }
    } catch (error) {
        console.log('无法加载真实数据文件');
    }
    
    // 3. 使用内置演示数据
    console.log('使用内置演示数据');
    hotpotData = getLocalDemoData();
}

// 加载真实数据集
async function loadRealData() {
    try {
        const response = await fetch('../data/hotpotqa_train.json');
        if (response.ok) {
            const data = await response.json();
            console.log('成功加载真实数据:', data.length, '条');
            return data;
        }
    } catch (error) {
        console.log('无法加载真实数据文件，使用内嵌数据');
    }
    return null;
}

// 本地演示数据 - 从真实数据集提取
function getLocalDemoData() {
    // 真实的多跳问答示例（来自HotpotQA）
    return [
        {
            id: 'real1',
            question: 'Which magazine was started first Arthur\'s Magazine or First for Women?',
            answer: 'Arthur\'s Magazine',
            type: 'comparison',
            level: 'medium',
            context: { 
                title: ['Arthur\'s Magazine', 'First for Women'], 
                sentences: [
                    ['Arthur\'s Magazine (1844–1846) was an American literary periodical published in Philadelphia in the 19th century.'],
                    ['First for Women is a woman\'s magazine published by Bauer Media Group in the USA. The magazine was started in 1989.']
                ]
            },
            supporting_facts: { title: ['Arthur\'s Magazine', 'First for Women'], sent_id: [0, 0] }
        },
        {
            id: 'real2',
            question: 'What is the nationality of the director of The Shawshank Redemption?',
            answer: 'American',
            type: 'bridge',
            level: 'medium',
            context: { 
                title: ['The Shawshank Redemption', 'Frank Darabont'], 
                sentences: [
                    ['The Shawshank Redemption is a 1994 American drama film.'],
                    ['Frank Darabont is an American film director.']
                ]
            },
            supporting_facts: { title: ['Frank Darabont'], sent_id: [1] }
        },
        {
            id: 'real3',
            question: 'Who directed The Green Mile?',
            answer: 'Frank Darabont',
            type: 'single',
            level: 'easy',
            context: { 
                title: ['The Green Mile'], 
                sentences: [
                    ['The Green Mile is a 1999 American drama film. It was directed by Frank Darabont.']
                ]
            },
            supporting_facts: { title: ['The Green Mile'], sent_id: [0] }
        },
        {
            id: 'real4',
            question: 'What company did the founder of the company that created the Portal game series work for before founding his own company?',
            answer: 'Valve Corporation',
            type: 'bridge',
            level: 'hard',
            context: { 
                title: ['Portal (video game)', 'Kim Swift'], 
                sentences: [
                    ['Portal is a puzzle platform game developed by Valve Corporation.'],
                    ['Kim Swift, the original project lead at Valve, left Valve in 2009 to found her own studio.']
                ]
            },
            supporting_facts: { title: ['Portal (video game)', 'Kim Swift'], sent_id: [0, 1] }
        },
        {
            id: 'real5',
            question: 'Who is older, Kim Swift or Gabe Newell?',
            answer: 'Gabe Newell',
            type: 'comparison',
            level: 'hard',
            context: { 
                title: ['Kim Swift', 'Gabe Newell'], 
                sentences: [
                    ['Kim Swift is an American video game designer, born in 1982.'],
                    ['Gabe Newell is an American computer programmer and businessman, born in 1962.']
                ]
            },
            supporting_facts: { title: ['Kim Swift', 'Gabe Newell'], sent_id: [0, 1] }
        }
    ];
}

// 上下文感知的搜索
function searchData(query, useContext = true) {
    const lowerQuery = query.toLowerCase();
    const keywords = query.split(/\s+/).filter(k => k.length > 2);
    
    // 检查是否是追问
    const isFollowUp = isContextualQuestion(query);
    let contextAnswer = null;
    let contextEntity = null;
    
    if (isFollowUp && chainHistory.length > 0 && useContext) {
        // 提取上一轮的答案作为上下文
        const lastItem = chainHistory[chainHistory.length - 1];
        contextAnswer = lastItem.answer;
        contextEntity = extractEntityFromAnswer(contextAnswer);
        console.log('检测到追问，上下文实体:', contextEntity);
    }
    
    // 优先搜索相关问题
    let results = [];
    
    // 如果是追问，尝试找关联的后续问题
    if (contextEntity) {
        results = hotpotData.filter(item => {
            const qLower = item.question.toLowerCase();
            const cLower = (item.context?.title || []).join(' ').toLowerCase();
            
            // 检查问题是否提到上下文实体
            const mentionsContext = qLower.includes(contextEntity.toLowerCase()) || 
                                    cLower.includes(contextEntity.toLowerCase());
            
            // 或者检查是否有关联关系
            const hasRelation = item.related_question && chainHistory.length > 0 &&
                                chainHistory[chainHistory.length - 1].result?.id === item.related_question;
            
            return mentionsContext || hasRelation;
        });
    }
    
    // 如果没有找到，尝试关键词搜索
    if (results.length === 0) {
        results = hotpotData.filter(item => {
            const text = `${item.question} ${item.answer} ${item.type || ''}`.toLowerCase();
            return keywords.some(kw => text.includes(kw.toLowerCase()));
        });
    }
    
    return results.slice(0, 5);
}

// 检测是否是上下文追问
function isContextualQuestion(query) {
    const lowerQuery = query.toLowerCase();
    const followUpIndicators = [
        '哪个', '什么', '哪里', 'who', 'what', 'where', 'which',
        '它', '他', '她', '这个', '那个', '的', '更多',
        'other', 'another', 'also', 'then', 'next',
        '更有名', '更早', '更大', '更小', '更老', '更新'
    ];
    return followUpIndicators.some(indicator => lowerQuery.includes(indicator));
}

// 从答案中提取关键实体
function extractEntityFromAnswer(answer) {
    if (!answer) return null;
    // 提取第一个主要名词/实体
    const parts = answer.split(/[,，、]/);
    return parts[0].trim();
}

// 更新统计数据
async function updateStatistics() {
    if (API_URL) {
        try {
            const response = await fetch(`${API_URL}/stats`);
            if (response.ok) {
                const stats = await response.json();
                document.getElementById('totalQuestions').textContent = stats.total_questions;
                return;
            }
        } catch (error) {
            console.log('获取远程统计失败，使用本地统计');
        }
    }
    
    // 本地计算统计
    document.getElementById('totalQuestions').textContent = hotpotData.length;
    
    let docs = 0;
    let sentences = 0;
    
    hotpotData.forEach(item => {
        if (item.context && item.context.title) {
            docs += item.context.title.length;
            if (item.context.sentences) {
                item.context.sentences.forEach(sentList => {
                    sentences += sentList.length;
                });
            }
        }
    });
    
    document.getElementById('totalDocs').textContent = docs;
    document.getElementById('totalSentences').textContent = sentences;
}

// 初始化知识图谱
function initNetwork() {
    const nodes = [];
    const edges = [];
    const colorMap = {
        question: { background: '#667eea', border: '#5a6fd6' },
        answer: { background: '#4ade80', border: '#22c55e' },
        document: { background: '#f093fb', border: '#e879f9' },
        entity: { background: '#fbbf24', border: '#f59e0b' }
    };
    
    nodes.push({ id: 'q1', label: '多跳问答', color: colorMap.question, shape: 'diamond', size: 40 });
    nodes.push({ id: 'ans', label: '答案', color: colorMap.answer, shape: 'star', size: 35 });
    nodes.push({ id: 'd1', label: '文档1', color: colorMap.document, shape: 'box' });
    nodes.push({ id: 'd2', label: '文档2', color: colorMap.document, shape: 'box' });
    nodes.push({ id: 'e1', label: '实体A', color: colorMap.entity });
    nodes.push({ id: 'e2', label: '实体B', color: colorMap.entity });
    
    edges.push({ from: 'q1', to: 'd1', label: '查询', color: '#667eea' });
    edges.push({ from: 'q1', to: 'd2', label: '查询', color: '#667eea' });
    edges.push({ from: 'd1', to: 'e1', label: '包含', color: '#f093fb' });
    edges.push({ from: 'd2', to: 'e2', label: '包含', color: '#f093fb' });
    edges.push({ from: 'e1', to: 'ans', label: '推导', color: '#4ade80' });
    edges.push({ from: 'e2', to: 'ans', label: '推导', color: '#4ade80' });
    
    const container = document.getElementById('network');
    const data = { nodes, edges };
    const options = {
        nodes: { shape: 'circle', font: { size: 12 }, borderWidth: 2 },
        edges: { smooth: { type: 'continuous' }, font: { size: 11 } },
        physics: { enabled: true, barnesHut: { gravitationalConstant: -3000 } }
    };
    
    network = new vis.Network(container, data, options);
}

// 更新知识图谱
function updateNetwork(results) {
    const nodes = [];
    const edges = [];
    const colorMap = {
        question: { background: '#667eea', border: '#5a6fd6' },
        answer: { background: '#4ade80', border: '#22c55e' },
        document: { background: '#f093fb', border: '#e879f9' },
        entity: { background: '#fbbf24', border: '#f59e0b' }
    };
    
    if (results.length === 0) {
        nodes.push({ id: 'empty', label: '暂无数据', color: { background: '#94a3b8' } });
    } else {
        const result = results[0];
        let nodeId = 0;
        
        nodes.push({ id: `q${nodeId++}`, label: '问题', color: colorMap.question, shape: 'diamond', size: 45 });
        nodes.push({ id: `a${nodeId++}`, label: result.answer, color: colorMap.answer, shape: 'star', size: 40 });
        
        const docs = result.context?.title || [];
        docs.forEach((doc, idx) => {
            const docId = `d${nodeId++}`;
            nodes.push({ id: docId, label: doc.length > 20 ? doc.substring(0, 20) + '...' : doc, color: colorMap.document, shape: 'box' });
            edges.push({ from: `q${0}`, to: docId, label: '检索', color: '#667eea' });
            
            if (result.supporting_facts) {
                const sfTitles = result.supporting_facts.title || [];
                if (sfTitles.includes(doc)) {
                    const factId = `f${nodeId++}`;
                    nodes.push({ id: factId, label: '支持事实', color: colorMap.entity });
                    edges.push({ from: docId, to: factId, label: '包含' });
                    edges.push({ from: factId, to: `a${0}`, label: '推导', color: '#4ade80' });
                }
            }
        });
        
        edges.push({ from: `q${0}`, to: `a${0}`, label: '答案', color: '#4ade80', dashes: true });
    }
    
    const data = { nodes, edges };
    network.setData(data);
}

// 执行查询
async function executeQuery() {
    const query = document.getElementById('queryInput').value.trim();
    if (!query) return;
    
    let results = [];
    
    if (API_URL) {
        try {
            const response = await fetch(`${API_URL}/search?q=${encodeURIComponent(query)}`);
            if (response.ok) {
                results = await response.json();
            }
        } catch (error) {
            console.log('API查询失败，使用本地搜索');
            results = searchData(query);
        }
    } else {
        results = searchData(query);
    }
    
    // 添加到思维链历史
    const realQuestion = results.length > 0 ? results[0].question : query;
    const answer = results.length > 0 ? results[0].answer : '未找到答案';
    const hopCount = (results.length > 0 && (results[0].type === 'comparison' || results[0].type === 'bridge')) ? 2 : 1;
    
    chainHistory.push({
        question: realQuestion,
        answer: answer,
        hopCount: hopCount,
        docs: results.length > 0 ? (results[0].context?.title || []).length : 0,
        result: results.length > 0 ? results[0] : null
    });
    
    // 更新统计
    totalHops += hopCount;
    totalDocs += chainHistory[chainHistory.length - 1].docs;
    
    // 显示思维链
    displayChain();
    updateChainStats();
    
    // 更新知识图谱
    updateChainNetwork();
    
    // 清空输入框
    document.getElementById('queryInput').value = '';
}

// 显示思维链
function displayChain() {
    const container = document.getElementById('chainResult');
    const vizContainer = document.getElementById('chainViz');
    const stepsContainer = document.getElementById('chainSteps');
    
    if (chainHistory.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <h3>开始你的思维链对话</h3>
                <p>在左侧输入问题，系统支持连续对话和追问</p>
            </div>
        `;
        vizContainer.style.display = 'none';
        return;
    }
    
    // 显示对话历史（带推理过程）
    let html = '';
    chainHistory.forEach((item, idx) => {
        const docs = item.result?.context?.title || [];
        
        html += `
            <div class="chain-item">
                <div class="chain-q">${item.question}</div>
                <div class="chain-a">${item.answer}</div>
                <div style="margin-left: 35px; margin-top: 10px;">
                    <div style="display: flex; gap: 10px; flex-wrap: wrap; margin-bottom: 8px;">
                        <span style="padding: 4px 10px; background: #e3f2fd; color: #1565c0; border-radius: 15px; font-size: 12px;">类型: ${item.result?.type || 'single'}</span>
                        <span style="padding: 4px 10px; background: #fff3e0; color: #e65100; border-radius: 15px; font-size: 12px;">跳数: ${item.hopCount}</span>
                    </div>
                    ${docs.length > 0 ? `
                    <div style="background: #f5f5f5; padding: 10px; border-radius: 8px; font-size: 13px;">
                        <strong style="color: #666;">📚 参考文档:</strong><br>
                        ${docs.slice(0, 3).map((doc, i) => `${i + 1}. ${doc}`).join('<br>')}
                    </div>
                    ` : ''}
                </div>
            </div>
        `;
    });
    container.innerHTML = html;
    container.scrollTop = container.scrollHeight;
    
    // 显示思维链可视化（真正的推理步骤）
    vizContainer.style.display = 'block';
    let stepsHtml = '';
    
    chainHistory.forEach((item, idx) => {
        const step1 = `<span class="chain-step" style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);">问题: ${item.question.substring(0, 30)}${item.question.length > 30 ? '...' : ''}</span>`;
        const step2 = `<span class="chain-step" style="background: linear-gradient(135deg, #f093fb 0%, #e879f9 100%);">检索文档 (${item.docs}个)</span>`;
        const step3 = `<span class="chain-step" style="background: linear-gradient(135deg, #4ade80 0%, #22c55e 100%);">答案: ${item.answer}</span>`;
        
        stepsHtml += step1 + '<span class="chain-arrow">→</span>' + step2 + '<span class="chain-arrow">→</span>' + step3;
        
        if (idx < chainHistory.length - 1) {
            stepsHtml += '<span class="chain-arrow" style="color: #4ade80;">⇒</span>';
        }
    });
    
    stepsContainer.innerHTML = stepsHtml;
}

// 更新思维链统计
function updateChainStats() {
    document.getElementById('totalQuestions').textContent = chainHistory.length;
    document.getElementById('hopCount').textContent = totalHops;
    document.getElementById('docCount').textContent = totalDocs;
}

// 清空思维链
function clearChain() {
    chainHistory = [];
    totalHops = 0;
    totalDocs = 0;
    displayChain();
    updateChainStats();
    initNetwork();
}

// 更新知识图谱（思维链模式）
function updateChainNetwork() {
    const nodes = [];
    const edges = [];
    const colorMap = {
        question: { background: '#667eea', border: '#5a6fd6' },
        answer: { background: '#4ade80', border: '#22c55e' },
        doc: { background: '#f093fb', border: '#e879f9' }
    };
    
    if (chainHistory.length === 0) {
        nodes.push({ id: 'empty', label: '开始对话', color: { background: '#94a3b8' } });
    } else {
        let nodeId = 0;
        
        // 添加问答节点
        chainHistory.forEach((item, idx) => {
            const qId = `q${nodeId++}`;
            const aId = `a${nodeId++}`;
            
            nodes.push({ id: qId, label: `Q${idx + 1}`, color: colorMap.question, shape: 'diamond', size: 30 });
            nodes.push({ id: aId, label: item.answer.substring(0, 15) + (item.answer.length > 15 ? '...' : ''), color: colorMap.answer, shape: 'circle', size: 25 });
            
            edges.push({ from: qId, to: aId, label: '回答', color: '#667eea' });
            
            // 如果有文档，添加文档节点
            if (item.result && item.result.context) {
                const docs = item.result.context.title || [];
                docs.slice(0, 3).forEach((doc, dIdx) => {
                    const docId = `d${nodeId++}`;
                    nodes.push({ id: docId, label: doc.substring(0, 12) + '...', color: colorMap.doc, shape: 'box', size: 15 });
                    edges.push({ from: aId, to: docId, label: '来源', color: '#f093fb' });
                });
            }
        });
    }
    
    const data = { nodes, edges };
    network.setData(data);
}

// 快速搜索
function quickSearch(query) {
    document.getElementById('queryInput').value = query;
    executeQuery();
}

// 显示查询结果
function displayResults(results, query) {
    const container = document.getElementById('queryResult');
    
    if (results.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <h3>未找到匹配的问题</h3>
                <p>尝试使用其他关键词搜索</p>
                <p style="font-size: 14px; margin-top: 10px;">数据是英文的，请使用英文关键词</p>
            </div>
        `;
        return;
    }
    
    let html = '';
    results.forEach((result, idx) => {
        const isMultiHop = result.type === 'comparison' || result.type === 'bridge';
        const hopCount = isMultiHop ? 2 : 1;
        
        let hopPathHtml = '<div class="hop-path">';
        const docs = result.context?.title || [];
        docs.slice(0, 3).forEach((doc, i) => {
            hopPathHtml += `<span class="hop-node">${i + 1}. ${doc.length > 25 ? doc.substring(0, 25) + '...' : doc}</span>`;
            if (i < Math.min(docs.length, 3) - 1) {
                hopPathHtml += '<span class="hop-arrow">→</span>';
            }
        });
        hopPathHtml += '<span class="hop-arrow">→</span>';
        hopPathHtml += `<span class="hop-answer">答案: ${result.answer}</span>`;
        hopPathHtml += '</div>';
        
        let supportingFactsHtml = '';
        if (result.supporting_facts) {
            supportingFactsHtml = '<div class="supporting-title">📚 支持事实：</div>';
            const titles = result.supporting_facts.title || [];
            const sentIds = result.supporting_facts.sent_id || [];
            
            titles.forEach((title, i) => {
                const sentIdx = sentIds[i] || 0;
                supportingFactsHtml += `
                    <div class="fact-item">
                        <div class="fact-title">📄 ${title}</div>
                        <div class="fact-text">句子索引: ${sentIdx}</div>
                    </div>
                `;
            });
        }
        
        html += `
            <div class="result-card">
                <h3>结果 ${idx + 1}</h3>
                <div class="question-text">❓ ${result.question}</div>
                <div class="answer-box">
                    <strong>答案:</strong>
                    <span class="answer-text">${result.answer}</span>
                </div>
                <div class="hop-info">
                    <span class="hop-badge ${isMultiHop ? 'multi' : ''}">
                        ${isMultiHop ? '🔗 多跳查询' : '📌 单跳查询'}
                    </span>
                    <span class="hop-badge">跳数: ${hopCount}</span>
                    <span class="hop-badge">类型: ${result.type || '未知'}</span>
                    <span class="hop-badge">难度: ${result.level || '未知'}</span>
                </div>
                ${hopPathHtml}
                ${supportingFactsHtml}
            </div>
        `;
    });
    
    container.innerHTML = html;
}

// 切换标签页
function showTab(tabName) {
    document.querySelectorAll('.tab-btn').forEach(btn => btn.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(content => content.classList.remove('active'));
    
    event.target.classList.add('active');
    document.getElementById(tabName).classList.add('active');
    
    if (tabName === 'graph' && !network) {
        initNetwork();
    }
}

// 页面加载完成后初始化
document.addEventListener('DOMContentLoaded', initApp);