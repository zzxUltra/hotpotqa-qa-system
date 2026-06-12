from flask import Flask, request, jsonify
from flask_cors import CORS
from arango import ArangoClient

app = Flask(__name__)
CORS(app)  # 允许跨域请求

# 连接到 ArangoDB
client = ArangoClient(hosts='http://192.168.248.128:8529')
db = client.db('hotpotqa', username='root', password='password')

# 集合引用
questions_collection = db.collection('questions')

@app.route('/api/search', methods=['GET'])
def search_questions():
    """搜索问答数据"""
    query = request.args.get('q', '').lower()
    
    if not query:
        return jsonify([])
    
    # 简单的关键词搜索
    results = []
    for doc in questions_collection:
        text = f"{doc.get('question', '')} {doc.get('answer', '')} {doc.get('type', '')}".lower()
        if query in text:
            results.append(doc)
            if len(results) >= 10:
                break
    
    return jsonify(results)

@app.route('/api/stats', methods=['GET'])
def get_stats():
    """获取统计数据"""
    total_questions = questions_collection.count()
    
    type_counts = {}
    level_counts = {}
    
    for doc in questions_collection:
        q_type = doc.get('type', 'other')
        level = doc.get('level', 'unknown')
        type_counts[q_type] = type_counts.get(q_type, 0) + 1
        level_counts[level] = level_counts.get(level, 0) + 1
    
    return jsonify({
        'total_questions': total_questions,
        'type_counts': type_counts,
        'level_counts': level_counts
    })

@app.route('/api/question/<qid>', methods=['GET'])
def get_question(qid):
    """获取单个问题详情"""
    doc = questions_collection.get(qid)
    if doc:
        return jsonify(doc)
    return jsonify({'error': 'Not found'}), 404

@app.route('/api/questions', methods=['GET'])
def get_all_questions():
    """获取所有问题（分页）"""
    page = int(request.args.get('page', 1))
    per_page = int(request.args.get('per_page', 20))
    
    results = []
    count = 0
    start_idx = (page - 1) * per_page
    
    for idx, doc in enumerate(questions_collection):
        if idx >= start_idx and count < per_page:
            results.append(doc)
            count += 1
        if idx >= start_idx + per_page:
            break
    
    return jsonify(results)

@app.route('/api/clusters', methods=['GET'])
def get_clusters():
    """获取聚类数据"""
    clusters = {
        '杂志/期刊': ['magazine', 'periodical', 'journal'],
        '人物/传记': ['born', 'birth', 'author', 'writer', 'musician'],
        '历史/时间': ['year', 'date', 'founded', 'started', 'first'],
        '地理/地点': ['city', 'capital', 'country', 'location'],
        '影视/娱乐': ['film', 'movie', 'actor', 'director'],
        '体育/运动': ['sport', 'team', 'player', 'championship', 'tennis']
    }
    
    cluster_counts = {}
    for topic, keywords in clusters.items():
        count = 0
        for doc in questions_collection:
            q = doc.get('question', '').lower()
            if any(kw in q for kw in keywords):
                count += 1
        cluster_counts[topic] = count
    
    return jsonify({
        'clusters': clusters,
        'counts': cluster_counts
    })

if __name__ == '__main__':
    print("启动 API 服务...")
    print("连接数据库: http://192.168.248.128:8529")
    app.run(host='0.0.0.0', port=5000, debug=True)