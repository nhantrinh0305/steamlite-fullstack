# SteamLite Class Diagram

```mermaid
classDiagram
    class User {
        +Int id
        +String username
        +String email
        +String role
    }

    class Admin {
        +Int id
        +Int userId
        +String permissions
        +updateGameStock(gameId, quantity)
    }

    class Developer {
        +Int id
        +Int userId
        +String company
    }

    class Game {
        +Int id
        +String title
        +Float price
        +Int stock
        +isInStock() Boolean
    }

    class Cart {
        +Int id
        +Int userId
    }

    class CartItem {
        +Int id
        +Int quantity
    }

    class Order {
        +Int id
        +Int userId
        +Float totalAmount
        +String status
    }

    class OrderItem {
        +Int id
        +Int quantity
        +Float finalUnitPrice
    }

    User "1" -- "0..1" Admin : has admin profile
    User "1" -- "0..1" Developer : has developer profile
    Developer "1" -- "0..*" Game : publishes
    Admin "1" ..> "0..*" Game : manages stock
    User "1" -- "0..1" Cart : owns
    Cart "1" *-- "0..*" CartItem : contains
    Game "1" -- "0..*" CartItem : added as
    User "1" -- "0..*" Order : places
    Order "1" *-- "1..*" OrderItem : contains
    Game "1" -- "0..*" OrderItem : purchased as
```

`Game.stock` is the available inventory. Admins set it from the dashboard, each completed checkout decrements it, and purchases are rejected if the remaining stock is insufficient.
