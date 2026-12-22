"""While building: download the KB-Whisper model (KBLab, CTranslate2 format), so that the container runs offline."""
import os
import sys

from huggingface_hub import snapshot_download

size = sys.argv[1]
target = f"/models/kb-whisper-{size}"
snapshot_download(f"KBLab/kb-whisper-{size}", local_dir=target,
                  allow_patterns=["model.bin", "config.json", "tokenizer.json", "vocabulary.json",
                                  "vocabulary.txt", "preprocessor_config.json", "added_tokens.json",
                                  "merges.txt", "vocab.json", "normalizer.json", "special_tokens_map.json",
                                  "tokenizer_config.json", "generation_config.json"])
print("downloaded:", size, sorted(os.listdir(target)))
