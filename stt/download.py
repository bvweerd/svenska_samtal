"""Bij het bouwen: het KB-Whisper-model (KBLab, CTranslate2-formaat) ophalen, zodat de container offline draait."""
import os
import sys

from huggingface_hub import snapshot_download

maat = sys.argv[1]
doel = f"/modellen/kb-whisper-{maat}"
snapshot_download(f"KBLab/kb-whisper-{maat}", local_dir=doel,
                  allow_patterns=["model.bin", "config.json", "tokenizer.json", "vocabulary.json",
                                  "vocabulary.txt", "preprocessor_config.json", "added_tokens.json",
                                  "merges.txt", "vocab.json", "normalizer.json", "special_tokens_map.json",
                                  "tokenizer_config.json", "generation_config.json"])
print("gedownload:", maat, sorted(os.listdir(doel)))
