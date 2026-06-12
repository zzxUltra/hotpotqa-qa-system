let realData = null;

async function loadData() {
    if (realData) return realData;
    
    try {
        const data = window.hotpotData || [];
        console.log(`成功加载 ${data.length} 条数据`);
        
        realData = {
            questions: data.map(q => ({
                id: q.id,
                question: q.question,
                answer: q.answer,
                type: q.type,
                level: q.level,
                supporting_facts: q.supporting_facts || { title: [], sent_id: [] },
                context: formatContext(q.context)
            }))
        };
        
        return realData;
    } catch (e) {
        console.error('加载数据失败:', e.message);
        return { questions: [] };
    }
}

function formatContext(context) {
    if (!context || !context.title) return [];
    
    return context.title.map((title, i) => ({
        title: title,
        sentences: (context.sentences && context.sentences[i]) ? context.sentences[i] : []
    }));
}

async function searchQuestions(query) {
    const data = await loadData();
    const lowerQuery = query.toLowerCase();
    
    return data.questions.filter(q => {
        const inQuestion = q.question.toLowerCase().includes(lowerQuery);
        const inAnswer = q.answer.toLowerCase().includes(lowerQuery);
        const inContext = q.context.some(doc => 
            doc.title.toLowerCase().includes(lowerQuery) ||
            doc.sentences.some(sent => sent.toLowerCase().includes(lowerQuery))
        );
        return inQuestion || inAnswer || inContext;
    });
}

async function getStatistics() {
    const data = await loadData();
    const stats = {
        totalQuestions: data.questions.length,
        totalDocuments: [...new Set(data.questions.flatMap(q => q.context.map(c => c.title)))].length,
        totalSentences: data.questions.reduce((acc, q) => acc + q.context.reduce((sum, c) => sum + c.sentences.length, 0), 0),
        typeDistribution: data.questions.reduce((acc, q) => {
            acc[q.type] = (acc[q.type] || 0) + 1;
            return acc;
        }, {})
    };
    return stats;
}

function getClusters() {
    const clusters = {
        "人物": ["Steve Jobs", "Bill Gates", "Tim Berners-Lee", "Stephen King", "Vincent van Gogh", "Frank Darabont"],
        "公司/技术": ["Apple Inc.", "Google", "Android", "iOS", "World Wide Web"],
        "地点": ["Brazil", "Rio de Janeiro", "Pacific Ocean", "Atlantic Ocean", "Mars"],
        "艺术/文学": ["The Starry Night", "The Shawshank Redemption"],
        "科学": ["Solar System"]
    };
    return clusters;
}

async function buildGraphData(question) {
    const nodes = [];
    const edges = [];
    
    nodes.push({
        id: `q_${question.id}`,
        label: question.question.substring(0, 30) + "...",
        color: "#667eea",
        shape: "box",
        font: { size: 14 }
    });
    
    const supportingTitles = question.supporting_facts && question.supporting_facts.title ? question.supporting_facts.title : [];
    
    question.context.forEach((doc, docIdx) => {
        const docId = `doc_${docIdx}`;
        const isSupporting = supportingTitles.includes(doc.title);
        
        nodes.push({
            id: docId,
            label: doc.title,
            color: isSupporting ? "#4caf50" : "#9e9e9e",
            shape: "ellipse",
            font: { size: 12 }
        });
        
        edges.push({
            from: `q_${question.id}`,
            to: docId,
            color: isSupporting ? "#4caf50" : "#ccc",
            width: isSupporting ? 3 : 1
        });
        
        doc.sentences.forEach((sent, sentIdx) => {
            const sentId = `sent_${docIdx}_${sentIdx}`;
            nodes.push({
                id: sentId,
                label: sent.substring(0, 20) + "...",
                color: "#ff9800",
                shape: "circle",
                font: { size: 10 }
            });
            
            edges.push({
                from: docId,
                to: sentId,
                color: "#ddd",
                width: 1
            });
        });
    });
    
    return { nodes, edges };
}