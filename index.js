import express from 'express'
import cors from 'cors'
import { MongoClient, ObjectId } from 'mongodb';
import 'dotenv/config'
import Stripe from 'stripe'
const app = express()
const port = process.env.PORT||5000

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY)

app.use(cors())
app.use(express.json())


const client = new MongoClient(`mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASS}@cluster0.7nx6agq.mongodb.net/`);
export async function connectToMongoDB() {
  try {
    await client.connect();
    console.log("You successfully connected to MongoDB!");
    return client;
  } catch (err) {
    console.dir(err);
  }
}










const connectMongo=await connectToMongoDB()

const myDB = connectMongo.db("equip-ease-server");
const allUsers = myDB.collection("user");
const allCategories = myDB.collection("categories");
const allApplications = myDB.collection("application");
const payments = myDB.collection("payments");
const sessionCollection = myDB.collection("session");


//middleware

const verifyToken=async(req,res,next)=>{
  const authHeader=req.headers.authorization
  if(!authHeader){
    res.status(401).send({message:'unauthorized'})
    return;
  }
  const token=authHeader.split(' ')[1]
  if(!token){
    res.status(401).send({message:'unauthorized'})
    return;
  }
  const query={token}
  const session=await sessionCollection .findOne(query)
  if(!session){
        res.status(401).send({message:'unauthorized'})
    return;
  }
  const userId=session.userId;
  const userQuery={_id:new ObjectId(userId)}
  const user=await allUsers.findOne(userQuery)
  if(!user){
     res.status(401).send({message:'unauthorized'})
    return;
  }
req.user=user
  next()
}


//middleware for customer
const verifyCustomer = async(req,res,next)=>{
if(req.user.role !== 'customer'){
  res.status(403).send({message:'Forbidden'})
    return;
}
next()
 }
//middleware for manager
const verifyManager = async(req,res,next)=>{
if(req.user.role !== 'manager'){
  res.status(403).send({message:'Forbidden'})
    return;
}
next()
 }
//middleware for admin
const verifyAdmin = async(req,res,next)=>{
if(req.user.role !== 'admin'){
  res.status(403).send({message:'Forbidden'})
    return;
}
next()
 }


//user
app.get('/user',async(req,res)=>{
  const query={}
  const result = await allUsers.find(query).toArray()
  res.send(result)
})

//user realted payment
app.get('/user/:id/premium',async(req,res)=>{
  const id=req.params.id
  const query={_id:new ObjectId(id)}
  const result=await allUsers.findOne(query,{projection:{premium:1}})
  res.send(result)
})



// Update User Role
app.patch('/users/:id/role',verifyToken, verifyAdmin,async (req, res) => {
    try {
        const { id } = req.params;
        const { role } = req.body;

        const allowedRoles = ['customer', 'manager', 'admin'];

        if (!allowedRoles.includes(role)) {
            return res.status(400).send({
                success: false,
                message: 'Invalid role'
            });
        }

        const result = await allUsers.updateOne(
            { _id: new ObjectId(id) },
            {
                $set: { role }
            }
        );

        if (result.matchedCount === 0) {
            return res.status(404).send({
                success: false,
                message: 'User not found'
            });
        }

        res.send({
            success: true,
            message: 'User role updated successfully'
        });

    } catch (error) {
        console.log(error);

        res.status(500).send({
            success: false,
            message: error.message
        });
    }
});


// equipment api
app.post('/categories',verifyToken,verifyManager,async(req,res)=>{
  const newCategories = {
    ...req.body,
    managerId: req.user._id.toString(),
    createdAt: new Date()
  };
  // console.log(newCategories)
  const result = await allCategories.insertOne(newCategories);
  res.send(result)
})

//get categories




app.get('/categories', async (req, res) => {
    try {
        const query = {};

        const {
            equipmentName,
            location,
            category,
            brand,
            price,
            search,
            managerId
        } = req.query;


        //manager 

         if(managerId){
    query.managerId=managerId
  }
        // Equipment Name Filter
        if (equipmentName) {
            query.equipmentName = {
                $regex: equipmentName,
                $options: "i"
            };
        }

        // Location Filter
        if (location) {
            query.location = {
                $regex: location,
                $options: "i"
            };
        }

        // Category Filter
        if (category) {
            query.category = category;
        }

        // Brand Filter
        if (brand) {
            query.brand = brand;
        }

        // Price Range Filter
        if (price && price !== "all") {
            const [minPrice, maxPrice] = price.split("-").map(Number);

            query.rentalPrice = {
                $gte: minPrice,
                $lte: maxPrice
            };
        }

        // Search Filter
        if (search) {
            query.$or = [
                {
                    equipmentName: {
                        $regex: search,
                        $options: "i"
                    }
                },
                {
                    description: {
                        $regex: search,
                        $options: "i"
                    }
                },
                {
                    terms: {
                        $regex: search,
                        $options: "i"
                    }
                },
                {
                    brand: {
                        $regex: search,
                        $options: "i"
                    }
                }
            ];
        }

        console.log("MongoDB Query:", query);

        const result = await allCategories.find(query).toArray();

        res.status(200).send(result);

    } catch (error) {
        console.error("Categories API Error:", error);

        res.status(500).send({
            message: "Failed to get categories",
            error: error.message
        });
    }
});




//get 1 categories

app.get('/categories/:id', async (req, res) => {
    const { id } = req.params;

    const result = await allCategories.findOne({
        _id: new ObjectId(id)
    });

    res.send(result);
});


//delete category
app.delete('/categories/:id',async(req,res)=>{
  const id = req.params.id
  const query = {
    $or:[
      {_id: new ObjectId(id)},
      {_id:id}
    ]
  }
   const result =await allCategories.deleteOne(query)
  res.send(result)
})



//post applicant

app.post('/application',verifyToken,verifyCustomer,async(req,res)=>{
   const newApplication = {
    ...req.body,
    userId: req.user._id.toString(),
    createdAt: new Date()
  };
//   console.log(newApplication)
  const result = await allApplications.insertOne(newApplication)
  res.send(result)
})

//get applications

app.get('/application', verifyToken, async (req, res) => {
    try {
        const query = {};

        if (req.query.applicantId) {
            query.userId = req.query.applicantId;
        }

        if (req.query.categoryId) {
            const categoryQuery = {
                _id: new ObjectId(req.query.categoryId)
            };

            const category = await allCategories.findOne(categoryQuery);

            if (!category) {
                return res.status(404).send({
                    message: 'Equipment not found'
                });
            }

            if (category.managerId !== req.user._id.toString() && req.user.role !=='admin') {
                return res.status(403).send({
                    message: 'Forbidden access'
                });
            }

            query.categoryId = req.query.categoryId;
        }

        const result = await allApplications.find(query).toArray();

        res.send(result);

    } catch (error) {
        res.status(500).send({
            message: error.message
        });
    }
});
app.delete('/application/:id',async(req,res)=>{
  const id = req.params.id
  const query = {
    $or:[
      {_id: new ObjectId(id)},
      {_id:id}
    ]
  }
   const result =await allApplications.deleteOne(query)
  res.send(result)
})

//count application
app.get('/application/count',async(req,res)=>{
  const query ={}
  if(req.query.applicantId){
    query.userId=req.query.applicantId
  }
  if(req.query.categoryId){
    query.categoryId=req.query.categoryId
  }
   const result= await allApplications.countDocuments(query)

  res.send({count:result})
})


//equipment rental

app.get('/my-equipment-rentals/:managerId', async (req, res) => {
  try {
    const managerId = req.params.managerId;

    // Find owner's equipment
    const equipments = await allCategories
      .find({ managerId })
      .toArray();

    const equipmentIds = equipments.map(item => item._id.toString());

    // Find bookings for owner's equipment
    const rentals = await allApplications
      .find({
        categoryId: { $in: equipmentIds }
      })
      .toArray();

    // Attach equipment information
    const result = rentals.map(rental => {
      const equipment = equipments.find(
        item => item._id.toString() === rental.categoryId
      );

      return {
        ...rental,
        equipmentName: equipment?.equipmentName,
        equipmentImage: equipment?.image,
        equipmentLocation: equipment?.location
      };
    });

    res.send(result);

  } catch (error) {
    res.status(500).send({
      message: "Failed to get equipment rentals",
      error: error.message
    });
  }
});



app.get("/admin/all-rentals", async (req, res) => {
  try {
    const result = await allApplications.aggregate([
      {
        $lookup: {
          from: "categories",
          let: { categoryId: "$categoryId" },
          pipeline: [
            {
              $match: {
                $expr: {
                  $eq: [
                    { $toString: "$_id" },
                    { $toString: "$$categoryId" }
                  ]
                }
              }
            }
          ],
          as: "equipment"
        }
      },
      {
        $unwind: "$equipment"
      },
      {
        $lookup: {
          from: "user",
          let: { userId: "$userId" },
          pipeline: [
            {
              $match: {
                $expr: {
                  $eq: [
                    { $toString: "$_id" },
                    { $toString: "$$userId" }
                  ]
                }
              }
            }
          ],
          as: "customer"
        }
      },
      {
        $unwind: {
          path: "$customer",
          preserveNullAndEmptyArrays: true
        }
      },
      {
        $project: {
          _id: 1,

          customerName: "$customer.name",
          customerEmail: "$customer.email",

          equipmentName: "$equipment.equipmentName",
          category: "$equipment.category",
          image: "$equipment.image",
          rentalPrice: "$equipment.rentalPrice",
          location: "$equipment.location",

          rentalDuration: 1,
          quantity: 1,
          bookingStatus: 1,
          paymentStatus: 1
        }
      }
    ]).toArray();

    res.send(result);

  } catch (error) {
    console.error("All Rentals Error:", error);

    res.status(500).send({
      success: false,
      message: error.message
    });
  }
});


//payment and user premium
app.post('/payments/checkout-verify',async(req,res)=>{
  const {sessionId} = req.body
  if(!sessionId){
    return res.send({success:false,message:'session id is required'})
  }

  //retrive checkout_session
  const {status,
        customer_email,
        metadata,
      payment_intent,
      payment_status} = await stripe.checkout.sessions.retrieve(sessionId);
 
 //1 verify 
 if (status === 'complete' && payment_status === 'paid'){

const sessionQuery = {sessionId}
const existingPayment=await payments.findOne(sessionQuery)
  

if(existingPayment){
  return res.send({success:false,message:'payment already verified'})
}



const payment={
  sessionId,
  status,
        customer_email,
        userId:metadata.userId,
      payment_intent,
      payment_status,
      payment_date:new Date()
 }
 
 const result = await payments.insertOne(payment)
 console.log({result})
 const updatedDoc={
  $set:{
    premium:true
  }
 }
 const updatedResult=await allUsers.updateOne({
  _id:new ObjectId(metadata.userId)
 },updatedDoc)
    res.send({success:true,result,updatedResult})
    return 
 }
 
   res.send({success:false,message:'verification false'})
})



// Manager Dashboard Stats
app.get(
  "/manager/dashboard/stats",
  verifyToken,
  verifyManager,
  async (req, res) => {
    try {
      const managerId = req.user._id.toString();

     // Managerequipment
      const equipments = await allCategories
        .find({ managerId })
        .project({ createdAt: 1 })
        .toArray();

      const equipmentIds = equipments.map(item => item._id.toString());

      const applications = await allApplications
        .find({
          categoryId: { $in: equipmentIds }
        })
        .project({ createdAt: 1 })
        .toArray();

      //Daily graph data
      const dailyStats = {};

      const addToDailyStats = (date, field) => {
        if (!date) return;

        const day = new Date(date).toISOString().slice(0, 10);

        if (!dailyStats[day]) {
          dailyStats[day] = {
            date: day,
            equipment: 0,
            applications: 0
          };
        }

        dailyStats[day][field]++;
      };

      equipments.forEach(item => {
        addToDailyStats(item.createdAt, "equipment");
      });

      applications.forEach(item => {
        addToDailyStats(item.createdAt, "applications");
      });

      const chartData = Object.values(dailyStats)
        .sort((a, b) => a.date.localeCompare(b.date));

      res.status(200).send({
        success: true,
        totalEquipment: equipments.length,
        totalApplications: applications.length,
        chartData
      });

    } catch (error) {
      console.log("Manager Dashboard Error:", error);

      res.status(500).send({
        success: false,
        message: error.message
      });
    }
  }
);


app.get('/', (req, res) => {
  res.send('Hello World!')
})

app.listen(port, () => {
  console.log(`Example app listening on port ${port}`)
})