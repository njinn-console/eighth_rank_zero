"""Eighth Rank // Zero chess engine. Portable Python; build.py compiles this subset to browser JS."""
P,N,B,R,Q,K = 1,2,3,4,5,6

def initial():
    return {"b":[-4,-2,-3,-5,-6,-3,-2,-4,-1,-1,-1,-1,-1,-1,-1,-1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,1,1,1,1,4,2,3,5,6,3,2,4], "turn":1, "rights":[True,True,True,True], "ep":-1, "half":0, "full":1}

def sign(x):
    if x > 0:
        return 1
    if x < 0:
        return -1
    return 0

def inside(r,c):
    return r >= 0 and r < 8 and c >= 0 and c < 8

def attacked(b,sq,by):
    r = sq // 8
    c = sq % 8
    for dc in [-1,1]:
        rr = r + by
        cc = c + dc
        if inside(rr,cc) and b[rr*8+cc] == by*P:
            return True
    for dr,dc in [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]:
        if inside(r+dr,c+dc) and b[(r+dr)*8+c+dc] == by*N:
            return True
    for dr,dc in [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]]:
        rr = r+dr
        cc = c+dc
        dist = 1
        while inside(rr,cc):
            v = b[rr*8+cc]
            if v != 0:
                if sign(v) == by:
                    a = abs(v)
                    if a == Q or (a == K and dist == 1) or (a == B and dr != 0 and dc != 0) or (a == R and (dr == 0 or dc == 0)):
                        return True
                break
            rr += dr
            cc += dc
            dist += 1
    return False

def in_check(s,side):
    for i in range(64):
        if s["b"][i] == side*K:
            return attacked(s["b"],i,-side)
    return True

def add_pawn(m,fr,to,sp):
    if to < 8 or to >= 56:
        for p in [Q,R,B,N]:
            m.append([fr,to,p,sp])
    else:
        m.append([fr,to,0,sp])

def pseudo(s):
    b = s["b"]
    side = s["turn"]
    moves = []
    for fr in range(64):
        v = b[fr]
        if sign(v) != side:
            continue
        p = abs(v)
        r = fr // 8
        c = fr % 8
        if p == P:
            nr = r-side
            if inside(nr,c) and b[nr*8+c] == 0:
                add_pawn(moves,fr,nr*8+c,0)
                if ((r == 6 and side == 1) or (r == 1 and side == -1)) and b[(r-2*side)*8+c] == 0:
                    moves.append([fr,(r-2*side)*8+c,0,0])
            for dc in [-1,1]:
                nc = c+dc
                if inside(nr,nc):
                    to = nr*8+nc
                    if sign(b[to]) == -side and abs(b[to]) != K:
                        add_pawn(moves,fr,to,0)
                    elif to == s["ep"] and b[r*8+nc] == -side*P:
                        moves.append([fr,to,0,1])
            continue
        if p == N:
            for dr,dc in [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]:
                if inside(r+dr,c+dc):
                    to = (r+dr)*8+c+dc
                    if sign(b[to]) != side and abs(b[to]) != K:
                        moves.append([fr,to,0,0])
            continue
        directions = []
        if p == B or p == Q or p == K:
            directions = directions + [[-1,-1],[-1,1],[1,-1],[1,1]]
        if p == R or p == Q or p == K:
            directions = directions + [[-1,0],[1,0],[0,-1],[0,1]]
        for dr,dc in directions:
            rr = r+dr
            cc = c+dc
            while inside(rr,cc):
                to = rr*8+cc
                if sign(b[to]) == side or abs(b[to]) == K:
                    break
                moves.append([fr,to,0,0])
                if b[to] != 0 or p == K:
                    break
                rr += dr
                cc += dc
        if p == K:
            base = 56
            right = 0
            if side == -1:
                base = 0
                right = 2
            if fr == base+4 and not attacked(b,fr,-side):
                if s["rights"][right] and b[base+7] == side*R and b[base+5] == 0 and b[base+6] == 0 and not attacked(b,base+5,-side) and not attacked(b,base+6,-side):
                    moves.append([fr,base+6,0,2])
                if s["rights"][right+1] and b[base] == side*R and b[base+1] == 0 and b[base+2] == 0 and b[base+3] == 0 and not attacked(b,base+3,-side) and not attacked(b,base+2,-side):
                    moves.append([fr,base+2,0,3])
    return moves

def apply_move(s,m):
    b = list(s["b"])
    rights = list(s["rights"])
    fr,to,promo,sp = m
    v = b[fr]
    side = sign(v)
    captured = b[to]
    b[to] = v
    b[fr] = 0
    if promo != 0:
        b[to] = side*promo
    if sp == 1:
        captured = b[to+side*8]
        b[to+side*8] = 0
    if sp == 2:
        b[fr+1] = b[fr+3]
        b[fr+3] = 0
    if sp == 3:
        b[fr-1] = b[fr-4]
        b[fr-4] = 0
    if v == K:
        rights[0] = False
        rights[1] = False
    if v == -K:
        rights[2] = False
        rights[3] = False
    for sq,ri in [[63,0],[56,1],[7,2],[0,3]]:
        if fr == sq or to == sq:
            rights[ri] = False
    ep = -1
    if abs(v) == P and abs(to-fr) == 16:
        ep = (to+fr)//2
    half = s["half"]+1
    if abs(v) == P or captured != 0:
        half = 0
    full = s["full"]
    if side == -1:
        full += 1
    return {"b":b,"turn":-side,"rights":rights,"ep":ep,"half":half,"full":full}

def legal_moves(s):
    out = []
    for m in pseudo(s):
        if not in_check(apply_move(s,m),s["turn"]):
            out.append(m)
    return out

def insufficient(s):
    minors = []
    for i in range(64):
        a = abs(s["b"][i])
        if a == P or a == R or a == Q:
            return False
        if a == N or a == B:
            minors.append([a,(i//8+i%8)%2])
    if len(minors) <= 1:
        return True
    color = minors[0][1]
    for a,c in minors:
        if a != B or c != color:
            return False
    return True

def status(s):
    moves = legal_moves(s)
    check = in_check(s,s["turn"])
    if len(moves) == 0:
        if check:
            return "checkmate"
        return "stalemate"
    if s["half"] >= 100 or insufficient(s):
        return "draw"
    if check:
        return "check"
    return "active"

def evaluate(s):
    score = 0
    values = [0,100,320,330,500,900,0]
    for i in range(64):
        v = s["b"][i]
        if v == 0:
            continue
        side = sign(v)
        p = abs(v)
        r = i//8
        c = i%8
        center = 7-abs(3.5-r)-abs(3.5-c)
        bonus = 0
        if p == P:
            bonus = (6-r)*9
            if side < 0:
                bonus = (r-1)*9
            bonus += center*3
        elif p == N or p == B:
            bonus = center*12
        elif p == Q:
            bonus = center*3
        score += side*(values[p]+bonus)
    return score*s["turn"]

def search(s,depth,alpha,beta):
    if depth == 0:
        return evaluate(s)
    moves = legal_moves(s)
    if len(moves) == 0:
        if in_check(s,s["turn"]):
            return -100000-depth
        return 0
    best = -1000000
    for m in moves:
        value = -search(apply_move(s,m),depth-1,-beta,-alpha)
        if value > best:
            best = value
        if value > alpha:
            alpha = value
        if alpha >= beta:
            break
    return best

def choose_move(s,depth):
    moves = legal_moves(s)
    best = -1000000
    choice = None
    for m in moves:
        value = -search(apply_move(s,m),depth-1,-1000000,-best)
        if value > best:
            best = value
            choice = m
    return choice
