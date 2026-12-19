"""Rank reference excerpts by lexical relevance."""
import re

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from .text import Passage

TOP_K = 3
MIN_SIMILARITY = 0.08
TOKEN = r"(?u)[$€£]?\d+(?:\.\d+)?%?|[^\W\d_]+(?:['’][^\W\d_]+)?"


class Retriever:
    def __init__(self, passages: list[Passage]):
        unique = {}
        for passage in passages:
            unique.setdefault(passage.text, passage)
        self.passages = list(unique.values())
        self.vectorizer = TfidfVectorizer(token_pattern=TOKEN, ngram_range=(1, 2))
        self.matrix = None
        if any(re.search(TOKEN, p.text) for p in self.passages):
            self.matrix = self.vectorizer.fit_transform(p.text for p in self.passages)

    def rank(self, claim: str, top_k: int = TOP_K, minimum: float = MIN_SIMILARITY):
        if self.matrix is None:
            return []
        query = self.vectorizer.transform([claim])
        scores = cosine_similarity(query, self.matrix).ravel()
        indices = sorted(range(len(scores)), key=lambda index: -scores[index])
        return [(self.passages[i], min(1.0, float(scores[i]))) for i in indices[:top_k] if scores[i] >= minimum]
