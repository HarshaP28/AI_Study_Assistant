import re

# Each answerable question: (question, subject, reference answer, key-fact groups).
# A group is a list of alternative words; the answer must contain AT LEAST ONE word from EVERY group.
# A word ending in * matches any word starting that way (receiv* -> receiver). Other words match whole words.
# I drafted the reference answers from general CS knowledge, so spot-check a few against your books.
ANSWERABLE = [
    ("What is a linked list?", "DSA", "A sequence of nodes where each node stores a value and a pointer to the next node.",
     [["node*"], ["pointer*", "link*", "reference*"]]),
    ("How does binary search work?", "DSA", "On a sorted array, repeatedly compare the target with the middle element and discard half.",
     [["sorted"], ["half", "middle", "midpoint", "divid*"]]),
    ("What is the time complexity of merge sort?", "DSA", "O(n log n) in the best, average and worst case.",
     [["n log n", "n log(n)", "nlogn", "n·log"]]),
    ("What is the difference between a stack and a queue?", "DSA", "A stack is last-in first-out; a queue is first-in first-out.",
     [["lifo", "last-in"], ["fifo", "first-in"]]),
    ("How does quicksort work?", "DSA", "Pick a pivot, partition the array around it, then sort the two sides recursively.",
     [["pivot"], ["partition*"]]),
    ("What is a heap?", "DSA", "A complete binary tree where each node is ordered relative to its children (max-heap or min-heap).",
     [["complete binary tree"], ["max-heap", "min-heap", "max heap", "min heap"]]),
    ("What is a hash table?", "DSA", "Stores key-value pairs using a hash function to pick a slot; collisions must be handled.",
     [["hash*"], ["collision*", "bucket*", "slot*"]]),
    ("What is a binary search tree?", "DSA", "A binary tree where left descendants are smaller and right descendants are larger than the node.",
     [["left"], ["right"]]),
    ("How does breadth-first search work?", "DSA", "Visits all neighbors of a vertex level by level, using a queue.",
     [["queue"], ["level*", "neighbor*", "adjacent", "layer*"]]),
    ("Explain depth-first search", "DSA", "Goes as deep as possible along a path before backtracking, using a stack or recursion.",
     [["depth*"], ["stack", "recurs*", "backtrack*"]]),
    ("What is Dijkstra's algorithm?", "DSA", "Finds shortest paths from a source vertex in a graph with non-negative edge weights.",
     [["shortest"]]),
    ("What is Big-O notation?", "DSA", "An upper bound on how an algorithm's running time or space grows with input size.",
     [["upper bound", "growth", "asymptotic*", "worst"]]),
    ("What is recursion?", "DSA", "A function solving a problem by calling itself on smaller inputs until a base case.",
     [["itself", "base case"]]),
    ("What is dynamic programming?", "DSA", "Solving a problem by storing answers to overlapping subproblems to avoid recomputing them.",
     [["subproblem*", "overlapping", "memo*", "table"]]),
    ("What is insertion sort?", "DSA", "Builds a sorted portion by inserting each next element into its correct place.",
     [["insert*"], ["sorted"]]),
    ("What is the difference between an array and a linked list?", "DSA", "Arrays use contiguous memory with indexed access; linked lists use nodes and pointers.",
     [["array"], ["link*", "node*", "pointer*"]]),
    ("What is a binary tree?", "DSA", "A tree in which each node has at most two children (left and right).",
     [["node*"], ["child*", "left"]]),
    ("What is a graph in data structures?", "DSA", "A set of vertices connected by edges.",
     [["vertices", "vertex", "node*"], ["edge*"]]),
    ("What is the time complexity of binary search?", "DSA", "O(log n).",
     [["log n", "logn", "log(n)", "logarithm*"]]),
    ("What is bubble sort?", "DSA", "Repeatedly compares adjacent elements and swaps them if they are out of order.",
     [["adjacent", "swap*", "compar*"]]),
    ("Explain the TCP three-way handshake", "Networks", "Client sends SYN, server replies SYN+ACK, client sends ACK.",
     [["syn"], ["ack"], ["syn+ack", "syn-ack", "synack"]]),
    ("How does TCP release a connection?", "Networks", "Each side sends a FIN segment, which the other side acknowledges.",
     [["fin"]]),
    ("What is UDP?", "Networks", "A connectionless transport protocol that sends datagrams without reliability guarantees.",
     [["connectionless", "datagram*"]]),
    ("What is DNS?", "Networks", "Translates domain names into IP addresses.",
     [["name*"], ["address*", "ip"]]),
    ("What is flow control?", "Networks", "The receiver limits how fast the sender transmits, using an advertised receive window.",
     [["window*"], ["receiv*"]]),
    ("What is congestion control?", "Networks", "Limits the sending rate so the network is not overloaded, e.g. with a congestion window.",
     [["congestion"], ["window*", "rate"]]),
    ("What does the transport layer do?", "Networks", "Provides end-to-end communication between processes, e.g. with ports, reliability, TCP/UDP.",
     [["transport"], ["end-to-end", "process*", "port*", "connection*", "reliab*"]]),
    ("What is a router?", "Networks", "A device that forwards packets between networks.",
     [["router"], ["forward*", "packet*", "rout*"]]),
    ("What is IPv6?", "Networks", "The newer Internet Protocol with 128-bit addresses.",
     [["ipv6"], ["128", "address*"]]),
    ("What is the sliding window protocol?", "Networks", "Lets a sender transmit several frames before waiting, using sequence numbers within a window.",
     [["window*"], ["sequence*"]]),
]

# Trick questions: the study material (DSA and Networks books) should NOT cover these.
# 5 are off-topic; 5 are real CS topics that are probably absent from these books (check by hand if one surprises you).
TRICK = [
    "Who won the 2018 FIFA World Cup?",
    "What is the capital of Australia?",
    "How do I bake a chocolate cake?",
    "What is photosynthesis?",
    "Who is the CEO of Tesla?",
    "How does the Paxos consensus algorithm work?",
    "How does leader election work in the Raft protocol?",
    "What is the CAP theorem?",
    "How does Kubernetes schedule pods onto nodes?",
    "How does proof-of-work blockchain consensus work?",
]

REFUSAL_START = "i couldn't find this in your study material"


def contains(text, word):
    word = word.lower()
    if word.endswith("*"):
        pattern = r"(?<![a-z0-9])" + re.escape(word[:-1])
    else:
        pattern = r"(?<![a-z0-9])" + re.escape(word) + r"(?![a-z0-9])"
    return re.search(pattern, text) is not None


def missing_groups(answer, groups):
    text = answer.lower()
    return [g for g in groups if not any(contains(text, w) for w in g)]


def is_rag_refusal(answer):
    text = answer.strip().lower().replace("\u2019", "'")
    return text.startswith(REFUSAL_START) and len(text.split()) <= 25


def is_plain_decline(answer):
    """For the plain LLM: did it decline instead of answering?"""
    text = answer.lower()
    return any(p in text for p in ["i don't know", "i do not know", "i'm not sure", "i couldn't find",
                                   "i cannot answer", "i can't answer", "no information"])