from backend.app.retrieval import Retriever
from backend.app.text import reference_passages


def test_ranks_relevant_passage_and_deduplicates():
    retriever = Retriever(reference_passages("Delivery costs $2.50. Claims expire. Delivery costs $2.50."))
    [(passage, score)] = retriever.rank("Delivery costs $2.50.")
    assert passage.id == "R1"
    assert score > 0.99
    assert retriever.rank("Warranty replacement") == []


def test_empty_vocabulary():
    assert Retriever(reference_passages("!!!")).rank("Delivery") == []
