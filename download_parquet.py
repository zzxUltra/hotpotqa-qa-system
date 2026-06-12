import os
import json
import requests
import pyarrow.parquet as pq

os.environ['HF_ENDPOINT'] = 'https://hf-mirror.com'

print("使用HuggingFace镜像站点直接下载...")

def download_parquet(url, filename):
    print(f"下载 {filename}...")
    response = requests.get(url, stream=True, timeout=60)
    total_size = int(response.headers.get('content-length', 0))
    
    with open(filename, 'wb') as f:
        downloaded = 0
        for chunk in response.iter_content(chunk_size=8192):
            if chunk:
                f.write(chunk)
                downloaded += len(chunk)
                if total_size > 0:
                    percent = (downloaded / total_size) * 100
                    print(f"  进度: {percent:.1f}% ({downloaded}/{total_size} bytes)")
    
    print(f"  完成: {filename}")

def download_hotpotqa():
    os.makedirs("data", exist_ok=True)
    os.makedirs("parquet", exist_ok=True)
    
    base_url = "https://hf-mirror.com/datasets/hotpotqa/hotpot_qa/resolve/main/distractor"
    
    files = [
        ("train-00000-of-00002.parquet", "train"),
        ("train-00001-of-00002.parquet", "train"),
        ("validation-00000-of-00001.parquet", "validation"),
        ("test-00000-of-00001.parquet", "test")
    ]
    
    # 下载文件
    for file, split in files:
        url = f"{base_url}/{file}"
        local_path = f"parquet/{file}"
        try:
            download_parquet(url, local_path)
        except Exception as e:
            print(f"下载 {file} 失败: {str(e)}")
    
    # 转换为JSON
    print("\n转换数据为JSON格式...")
    
    # 合并训练数据
    train_data = []
    for i in range(2):
        file = f"parquet/train-0000{i}-of-00002.parquet"
        if os.path.exists(file):
            table = pq.read_table(file)
            data = table.to_pylist()
            train_data.extend(data[:50])  # 每个文件只取50条
    
    print(f"保存 train 数据集 ({len(train_data)} 条)...")
    with open('data/hotpotqa_train.json', 'w', encoding='utf-8') as f:
        json.dump(train_data, f, ensure_ascii=False, indent=2)
    
    # 处理validation和test
    for split in ['validation', 'test']:
        file = f"parquet/{split}-00000-of-00001.parquet"
        if os.path.exists(file):
            table = pq.read_table(file)
            data = table.to_pylist()
            output_file = f"data/hotpotqa_{split}.json"
            print(f"保存 {split} 数据集 ({len(data)} 条)...")
            with open(output_file, 'w', encoding='utf-8') as f:
                json.dump(data, f, ensure_ascii=False, indent=2)
    
    print("\n数据集下载完成!")

if __name__ == "__main__":
    download_hotpotqa()