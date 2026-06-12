from arango import ArangoClient
import json
import os
import sys

def import_data_to_arango():
    client = ArangoClient(hosts='http://192.168.248.128:8529')
    
    try:
        sys_db = client.db('_system', username='root', password='password')
        
        # 删除旧数据库（如果存在）
        if sys_db.has_database('hotpotqa'):
            sys_db.delete_database('hotpotqa')
            print("删除旧数据库")
        
        sys_db.create_database('hotpotqa')
        print("创建数据库 hotpotqa")
        
        db = client.db('hotpotqa', username='root', password='password')
        
        collections = ['questions', 'documents', 'sentences', 'relations']
        for coll in collections:
            db.create_collection(coll)
            print(f"创建集合 {coll}")
        
        questions_coll = db.collection('questions')
        docs_coll = db.collection('documents')
        sentences_coll = db.collection('sentences')
        relations_coll = db.collection('relations')
        
        # 导入训练集
        with open('data/hotpotqa_train.json', 'r', encoding='utf-8') as f:
            questions = json.load(f)
        
        print(f"\n导入训练集 ({len(questions)} 条)...")
        doc_id_map = {}
        
        for q in questions:
            question_doc = {
                '_key': q['id'],
                'question': q['question'],
                'answer': q['answer'],
                'type': q['type'],
                'level': q['level'],
                'context': q.get('context', {}),
                'supporting_facts': q.get('supporting_facts', [])
            }
            questions_coll.insert(question_doc)
            
            context = q['context']
            titles = context.get('title', [])
            sentences_list = context.get('sentences', [])
            
            for i, title in enumerate(titles):
                doc_key = f"doc_{q['id']}_{i}"
                doc_doc = {
                    '_key': doc_key,
                    'title': title,
                    'question_id': q['id']
                }
                docs_coll.insert(doc_doc)
                
                if i < len(sentences_list):
                    for j, sent in enumerate(sentences_list[i]):
                        sent_key = f"sent_{q['id']}_{i}_{j}"
                        sent_doc = {
                            '_key': sent_key,
                            'text': sent,
                            'doc_key': doc_key,
                            'position': j
                        }
                        sentences_coll.insert(sent_doc)
            
            print(f"  已导入: {q['question'][:40]}...")
        
        # 导入验证集（前50条）
        with open('data/hotpotqa_validation.json', 'r', encoding='utf-8') as f:
            val_questions = json.load(f)
        
        print(f"\n导入验证集 ({len(val_questions[:50])} 条)...")
        for q in val_questions[:50]:
            try:
                question_doc = {
                    '_key': f"val_{q['id']}",
                    'question': q['question'],
                    'answer': q['answer'],
                    'type': q['type'],
                    'level': q['level']
                }
                questions_coll.insert(question_doc)
                
                context = q['context']
                titles = context.get('title', [])
                sentences_list = context.get('sentences', [])
                
                for i, title in enumerate(titles[:10]):
                    doc_key = f"doc_val_{q['id']}_{i}"
                    doc_doc = {
                        '_key': doc_key,
                        'title': title,
                        'question_id': f"val_{q['id']}"
                    }
                    docs_coll.insert(doc_doc)
            except Exception as e:
                pass
        
        print("\n" + "="*50)
        print("数据导入完成!")
        print("="*50)
        print(f"\n统计信息:")
        print(f"  问题数量: {questions_coll.count()}")
        print(f"  文档数量: {docs_coll.count()}")
        print(f"  句子数量: {sentences_coll.count()}")
        
    except Exception as e:
        print(f"\n导入失败: {str(e)}")
        import traceback
        traceback.print_exc()

if __name__ == "__main__":
    import_data_to_arango()